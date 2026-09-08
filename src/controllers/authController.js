const User = require('../models/User');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Customer = require('../models/Customer');
const Vendor = require('../models/Vendor');
const { generateTokens } = require('../config/auth');
const { createCognitoUser, updateCognitoUser, changeUserPassword, setCognitoUserPassword, deleteCognitoUser, disableCognitoUser, enableCognitoUser, listCognitoUsers } = require('../services/cognitoService');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { uploadToS3 } = require('../services/s3Storage');

const timingSafeEqual = (a, b) => {
  try {
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
  } catch {
    return false
  }
}

const login = async (req, res) => {
  try {
    const { email, username, password, loginType } = req.body;
    const identifier = username || email;

    // Validate input
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/email and password are required' });
    }

    // Hardcoded super admin login — credentials from env vars
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@tradenxt.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'tradenxt123';
    if (timingSafeEqual(identifier, adminEmail) && timingSafeEqual(password, adminPassword)) {
      const { accessToken, refreshToken } = generateTokens('admin');
      return res.json({
        success: true,
        message: 'Login successful',
        token: accessToken,
        user: {
          id: 'admin',
          email: 'admin@tradenxt.com',
          firstName: 'TradeNXT',
          lastName: 'Admin',
          name: 'TradeNXT Admin',
          role: 'super_admin',
          displayRole: 'Super Admin',
          userType: 'super_admin',
          companyId: null
        },
        accessToken,
        refreshToken
      });
    }

    let user;
    try {
      // Try username first (vendor login), then email
      if (typeof identifier === 'string' && identifier.includes('@')) {
        // Email login: check if multiple vendor accounts exist with this email
        const users = await User.find({ email: identifier.toLowerCase().trim() }).populate('customerId').populate('vendorId');
        if (users.length > 1) {
          // Multiple accounts with same email (different clients) — must use username
          const vendorUsers = users.filter(u => u.userType === 'vendor');
          if (vendorUsers.length > 1) {
            return res.status(400).json({ error: 'Multiple accounts exist with this email. Please login using your username instead.' });
          }
        }
        user = users[0] || null;
      } else {
        user = await User.findOne({ username: identifier.toLowerCase().trim() }).populate('customerId').populate('vendorId');
      }
    } catch (dbError) {
      console.error('Database error during login:', dbError);
      return res.status(500).json({ error: 'Database connection error. Please try again.' });
    }

    console.log(`[Login] identifier=${identifier}, role=${user?.role}, isActive=${user?.isActive}`);

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Vendor users must have a password set
    if (user.userType === 'vendor' && !user.password) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (user.isLocked()) {
      return res.status(401).json({ error: 'Account temporarily locked' });
    }

    // Validate loginType matches user's actual role from DB
    if (loginType && loginType !== 'vendor') {
      const expectedRole = loginType === 'central' ? 'central_admin' : 'branch_admin';
      if (user.role !== expectedRole) {
        const label = loginType === 'central' ? 'Central Admin' : 'Branch Admin';
        return res.status(401).json({ success: false, message: `This account is not a ${label}. Please use the correct login type.` });
      }
    }

    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      user.loginAttempts += 1;
      
      if (user.loginAttempts >= 5) {
        user.lockUntil = Date.now() + 30 * 60 * 1000; // 30 minutes
      }
      
      await user.save();
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Reset login attempts on successful login
    user.loginAttempts = 0;
    user.lockUntil = undefined;
    user.lastLogin = new Date();
    await user.save();

    // Cognito migration: if migrated but password not yet synced, sync now
    // We have the plaintext password right here — use it before it's gone
    if (
      ['central_admin', 'branch_admin'].includes(user.role) &&
      user.cognitoMigrated === true &&
      user.cognitoPasswordSynced !== true
    ) {
      try {
        await setCognitoUserPassword(user.email, password, false)
        await User.findByIdAndUpdate(user._id, { cognitoPasswordSynced: true })
      } catch (cognitoErr) {
        console.error('[login] Cognito password sync failed (non-fatal):', cognitoErr.message)
      }
    }

    const { accessToken, refreshToken } = generateTokens(user._id);

    // Determine display role based on user role and type
    let displayRole = user.role;
    if (user.role === 'central_admin') {
      displayRole = 'Central Admin';
    } else if (user.role === 'branch_admin') {
      displayRole = 'Branch Admin';
    } else if (user.role === 'super_admin') {
      displayRole = 'Super Admin';
    } else if (user.role === 'vendor') {
      displayRole = 'Vendor';
    }

    const responseData = {
      success: true,
      message: 'Login successful',
      token: accessToken,
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        name: `${user.firstName} ${user.lastName}`.trim(),
        role: user.role,
        displayRole: displayRole,
        userType: user.userType,
        profileImage: user.profileImage || null,
        branchId: user.branchId,
        customerId: user.customerId?._id || user.customerId,
        companyId: user.customerId?._id || user.customerId || null,
        companyName: user.customerId?.companyName || null,
        clientHandle: user.customerId?.clientHandle || null,
        logoUrl: user.customerId?.logoUrl || null,
        branchName: null,
        canApproveOrders: user.canApproveOrders || false,
        canCreateBranches: user.canCreateBranches || false,
        mustChangePassword: user.mustChangePassword || false,
        byvEnabled: user.customerId?.settings?.byvEnabled || false
      },
      accessToken,
      refreshToken
    };

    // For any user with a branchId, fetch branch name
    if (user.branchId) {
      try {
        const branch = await Customer.findById(user.branchId).populate('parentCustomerId', 'companyName clientHandle logoUrl');
        if (branch) {
          responseData.user.branchName = branch.branchName || branch.companyName || null;
          if (branch.parentCustomerId) {
            responseData.user.companyName = branch.parentCustomerId.companyName || responseData.user.companyName;
            responseData.user.clientHandle = branch.parentCustomerId.clientHandle || responseData.user.clientHandle;
            responseData.user.logoUrl = branch.parentCustomerId.logoUrl || responseData.user.logoUrl;
          }
          // If parentCustomerId missing, clientHandle already resolved from customerId above
        }
      } catch { /* non-fatal */ }
    } else if (user.role === 'branch_admin' && user.customerId) {
      // Fallback: branchId not set but customerId exists
      try {
        const customerId = user.customerId?._id || user.customerId;
        const customer = await Customer.findById(customerId).select('companyName branchName customerType parentCustomerId clientHandle logoUrl').populate('parentCustomerId', 'companyName clientHandle logoUrl');
        if (customer) {
          if (customer.customerType === 'branch' && customer.parentCustomerId) {
            responseData.user.companyName = customer.parentCustomerId.companyName || customer.companyName || null;
            responseData.user.branchName = customer.branchName || customer.companyName || null;
            responseData.user.clientHandle = customer.parentCustomerId.clientHandle || responseData.user.clientHandle;
            responseData.user.logoUrl = customer.parentCustomerId.logoUrl || responseData.user.logoUrl;
          } else {
            responseData.user.companyName = customer.companyName || null;
          }
        }
      } catch { /* non-fatal */ }
    }

    // Add vendor-specific fields if user is a vendor
    if (user.role === 'vendor' && user.vendorId) {
      responseData.user.vendorId = user.vendorId._id || user.vendorId;
      responseData.user.isActive = user.isActive;
      responseData.user.username = user.username;
      // Fetch vendorHandle and logoUrl from the Vendor document
      try {
        const vendorDoc = await Vendor.findById(user.vendorId._id || user.vendorId).select('vendorHandle logoUrl');
        if (vendorDoc) {
          responseData.user.vendorHandle = vendorDoc.vendorHandle || null;
          responseData.user.logoUrl = vendorDoc.logoUrl || null;
        }
      } catch { /* non-fatal */ }
    }

    res.json(responseData);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'An error occurred during login. Please try again.' });
  }
};

const refreshToken = async (req, res) => {
  try {
    const { refreshToken: token } = req.body;
    
    if (!token) {
      return res.status(401).json({ error: 'Refresh token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id);
    
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user._id);

    res.json({
      accessToken,
      refreshToken: newRefreshToken
    });
  } catch (error) {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
};

const logout = async (req, res) => {
  // In a production app, you'd blacklist the token in Redis
  res.json({ message: 'Logged out successfully' });
};

const getMe = async (req, res) => {
  // Re-fetch customer to get live byvEnabled value
  let byvEnabled = false;
  let companyName = null;
  let branchName = null;
  let clientHandle = null;
  let logoUrl = null;
  try {
    const rawCustomerId = req.user.customerId;
    const customerId = rawCustomerId?._id ?? rawCustomerId;
    if (customerId) {
      const customer = await Customer.findById(customerId).select('settings.byvEnabled companyName clientHandle logoUrl');
      byvEnabled = customer?.settings?.byvEnabled || false;
      companyName = customer?.companyName || null;
      clientHandle = customer?.clientHandle || null;
      logoUrl = customer?.logoUrl || null;
    }
    // For any user with a branchId, get branch name and parent company name
    if (req.user.branchId) {
      const branchIdVal = req.user.branchId?._id || req.user.branchId;
      const branch = await Customer.findById(branchIdVal).populate('parentCustomerId', 'companyName clientHandle logoUrl');
      if (branch) {
        branchName = branch.branchName || branch.companyName || null;
        if (branch.parentCustomerId) {
          companyName = branch.parentCustomerId.companyName || companyName;
          clientHandle = branch.parentCustomerId.clientHandle || clientHandle;
          logoUrl = branch.parentCustomerId.logoUrl || logoUrl;
        }
        // If parentCustomerId missing, clientHandle already resolved from customerId above
      }
    } else if (req.user.role === 'branch_admin' && !req.user.branchId && customerId) {
      // Fallback: branchId not set but customerId exists
      const customer = await Customer.findById(customerId).select('companyName branchName customerType parentCustomerId clientHandle logoUrl').populate('parentCustomerId', 'companyName clientHandle logoUrl');
      if (customer) {
        if (customer.customerType === 'branch' && customer.parentCustomerId) {
          companyName = customer.parentCustomerId.companyName || customer.companyName || null;
          branchName = customer.branchName || customer.companyName || null;
          clientHandle = customer.parentCustomerId.clientHandle || clientHandle;
          logoUrl = customer.parentCustomerId.logoUrl || logoUrl;
        } else {
          companyName = customer.companyName || null;
        }
      }
    }
  } catch { /* non-fatal */ }

  // Determine display role based on user role and type
  let displayRole = req.user.role;
  if (req.user.role === 'central_admin') {
    displayRole = 'Central Admin';
  } else if (req.user.role === 'branch_admin') {
    displayRole = 'Branch Admin';
  } else if (req.user.role === 'super_admin') {
    displayRole = 'Super Admin';
  }

  res.json({
    user: {
      id: req.user._id,
      email: req.user.email,
      firstName: req.user.firstName,
      lastName: req.user.lastName,
      phone: req.user.phone || '',
      profileImage: req.user.profileImage || null,
      role: req.user.role,
      displayRole: displayRole,
      userType: req.user.userType,
      branchId: req.user.branchId,
      customerId: req.user.customerId?._id ?? req.user.customerId,
      locationAccess: req.user.locationAccess,
      companyName,
      clientHandle,
      logoUrl,
      branchName,
      byvEnabled,
      // Vendor-specific fields
      ...(req.user.role === 'vendor' ? await (async () => {
        try {
          const vid = req.user.vendorId?._id ?? req.user.vendorId;
          const vendorDoc = vid ? await Vendor.findById(vid).select('vendorHandle logoUrl') : null;
          return {
            vendorId: req.user.vendorId?._id ?? req.user.vendorId,
            username: req.user.username,
            vendorHandle: vendorDoc?.vendorHandle || null,
            logoUrl: vendorDoc?.logoUrl || null,
          };
        } catch {
          return {
            vendorId: req.user.vendorId?._id ?? req.user.vendorId,
            username: req.user.username,
            vendorHandle: null,
            logoUrl: null,
          };
        }
      })() : {})
    }
  });
};

const updateProfile = async (req, res) => {
  try {
    const { firstName, lastName, phone, profileImage } = req.body;
    const updateData = {};
    if (firstName !== undefined) updateData.firstName = firstName.trim();
    if (lastName !== undefined) updateData.lastName = lastName.trim();
    if (phone !== undefined) updateData.phone = phone.trim();
    if (profileImage !== undefined) updateData.profileImage = profileImage;

    // Validate
    if (updateData.firstName !== undefined && !updateData.firstName) {
      return res.status(400).json({ error: 'First name is required' });
    }
    if (updateData.lastName !== undefined && !updateData.lastName) {
      return res.status(400).json({ error: 'Last name is required' });
    }
    if (updateData.phone && !/^[0-9]{10}$/.test(updateData.phone)) {
      return res.status(400).json({ error: 'Phone must be exactly 10 digits' });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json({ success: true, message: 'Profile updated successfully', user: {
      id: user._id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone || '',
      profileImage: user.profileImage || null,
      role: user.role
    }});
  } catch (error) {
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

const uploadAvatar = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const result = await uploadToS3(req.file, 'profile-avatars');
    const imageUrl = typeof result === 'string' ? result : result.url;

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { profileImage: imageUrl },
      { new: true }
    ).select('-password');

    res.json({ success: true, profileImage: user.profileImage });
  } catch (error) {
    res.status(500).json({ error: 'Failed to upload avatar' });
  }
};

const getAvatarUploadUrl = async (req, res) => {
  try {
    const bucketName = process.env.AWS_S3_BUCKET_NAME;
    const region = process.env.AWS_S3_REGION || 'ap-south-1';

    if (!bucketName) {
      return res.status(500).json({ error: 'S3 not configured' });
    }

    const fileName = `profile-avatars/${Date.now()}-${req.user._id}.jpg`;
    const s3Client = new S3Client({ region });

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: fileName,
      ContentType: req.query.contentType || 'image/jpeg',
    });

    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
    const publicUrl = `https://${bucketName}.s3.${region}.amazonaws.com/${fileName}`;

    res.json({ success: true, uploadUrl, publicUrl });
  } catch (error) {
    console.error('Presigned URL error:', error);
    res.status(500).json({ error: 'Failed to generate upload URL' });
  }
};

const confirmAvatar = async (req, res) => {
  try {
    const { imageUrl } = req.body;
    if (!imageUrl) return res.status(400).json({ error: 'imageUrl is required' });

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { profileImage: imageUrl },
      { new: true }
    ).select('-password');

    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, profileImage: user.profileImage });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update avatar' });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, cognitoAccessToken } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'currentPassword and newPassword are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }
    if (!cognitoAccessToken) {
      return res.status(400).json({ error: 'Cognito access token is required' });
    }
    if (req.user._id === 'admin') {
      return res.status(400).json({ error: 'Password change not supported for this account.' });
    }

    await changeUserPassword(cognitoAccessToken, currentPassword, newPassword)

    // Sync new password to MongoDB
    const userId = req.user._id?.toString()
    if (userId && userId !== 'admin') {
      const newHash = await bcrypt.hash(newPassword, 12)
      await User.findByIdAndUpdate(userId, {
        $set: { password: newHash, mustChangePassword: false, passwordSetAt: new Date() }
      })
    }

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    console.error('[changePassword] error:', error.message);
    const msg = error.message || ''
    if (msg.includes('Current password is incorrect')) {
      return res.status(401).json({ error: 'Current password is incorrect.' })
    }
    if (msg.includes('Too many attempts')) {
      return res.status(429).json({ error: error.message })
    }
    res.status(500).json({ error: 'Failed to change password' });
  }
};

const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@tradenxt.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'tradenxt123';
    if (!timingSafeEqual(email, adminEmail) || !timingSafeEqual(password, adminPassword)) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    const { accessToken, refreshToken } = generateTokens('admin');
    return res.json({
      success: true,
      message: 'Login successful',
      token: accessToken,
      user: {
        id: 'admin',
        email: 'admin@tradenxt.com',
        firstName: 'TradeNXT',
        lastName: 'Admin',
        name: 'TradeNXT Admin',
        role: 'super_admin',
        displayRole: 'Super Admin',
        userType: 'super_admin',
        companyId: null
      },
      accessToken,
      refreshToken
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: 'An error occurred during login. Please try again.' });
  }
};

const cognitoLogin = async (req, res) => {
  try {
    const email = req.cognitoEmail || req.body.email
    if (!email) return res.status(400).json({ error: 'email is required' })

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .populate('customerId')
      .populate('branchId')

    // If not in MongoDB, treat as super_admin (dashboard Cognito user)
    if (!user) {
      const { accessToken, refreshToken } = generateTokens('admin')
      return res.json({
        success: true,
        token: accessToken,
        accessToken,
        refreshToken,
        user: {
          id: 'admin',
          email,
          role: 'super_admin',
          userType: 'super_admin',
          displayRole: 'Super Admin',
        },
      })
    }

    if (!user.isActive) {
      return res.status(401).json({ error: 'User not found or inactive' })
    }

    // Mark cognitoPasswordSynced true — they've now logged in via Cognito successfully
    if (!user.cognitoPasswordSynced) {
      await User.findByIdAndUpdate(user._id, { cognitoPasswordSynced: true, lastLogin: new Date() })
    } else {
      await User.findByIdAndUpdate(user._id, { lastLogin: new Date() })
    }

    const { accessToken, refreshToken } = generateTokens(user._id)

    let displayRole = user.role
    if (user.role === 'central_admin') displayRole = 'Central Admin'
    else if (user.role === 'branch_admin') displayRole = 'Branch Admin'

    const responseUser = {
      id: user._id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      name: `${user.firstName} ${user.lastName}`.trim(),
      role: user.role,
      displayRole,
      userType: user.userType,
      branchId: user.branchId,
      customerId: user.customerId?._id || user.customerId,
      companyId: user.customerId?._id || user.customerId || null,
      companyName: user.customerId?.companyName || null,
      clientHandle: user.customerId?.clientHandle || null,
      logoUrl: user.customerId?.logoUrl || null,
      canApproveOrders: user.canApproveOrders || false,
      canCreateBranches: user.canCreateBranches || false,
      byvEnabled: user.customerId?.settings?.byvEnabled || false,
    }

    // Fetch branch info if needed
    if (user.branchId) {
      try {
        const branch = await Customer.findById(user.branchId).populate('parentCustomerId', 'companyName clientHandle logoUrl')
        if (branch) {
          responseUser.branchName = branch.branchName || branch.companyName || null
          if (branch.parentCustomerId) {
            responseUser.companyName = branch.parentCustomerId.companyName || responseUser.companyName
            responseUser.clientHandle = branch.parentCustomerId.clientHandle || responseUser.clientHandle
            responseUser.logoUrl = branch.parentCustomerId.logoUrl || responseUser.logoUrl
          }
        }
      } catch { /* non-fatal */ }
    }

    res.json({
      success: true,
      token: accessToken,
      accessToken,
      refreshToken,
      user: responseUser,
    })
  } catch (error) {
    console.error('[cognitoLogin]', error)
    res.status(500).json({ error: 'Login failed' })
  }
}

const cxoLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Search in cxoLogins array
    const customer = await Customer.findOne({
      'cxoLogins.email': normalizedEmail,
      isActive: true
    }).select('cxoLogins companyName clientHandle customerType');

    if (!customer) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const entry = customer.cxoLogins.find(l => l.email === normalizedEmail);
    if (!entry?.passwordHash) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, entry.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const loginType = customer.customerType === 'main_admin' ? 'client' : 'customer';
    res.json({
      success: true,
      loginType,
      companyName: customer.companyName,
      clientHandle: customer.clientHandle || null,
      customerId: customer._id
    });
  } catch (error) {
    console.error('CXO login error:', error);
    res.status(500).json({ error: 'An error occurred during login. Please try again.' });
  }
};

const createAdminUser = async (req, res) => {
  try {
    const { email, firstName, lastName, bootstrapSecret } = req.body;
    if (!email || !firstName || !lastName) {
      return res.status(400).json({ error: 'email, firstName and lastName are required' });
    }
    const secret = process.env.BOOTSTRAP_SECRET;
    if (!secret || bootstrapSecret !== secret) {
      return res.status(403).json({ error: 'Invalid bootstrap secret.' });
    }
    await createCognitoUser({ email, firstName, lastName });
    res.status(201).json({ success: true, message: `User created. A temporary password has been sent to ${email}.` });
  } catch (error) {
    if (error.name === 'UsernameExistsException') {
      return res.status(409).json({ error: 'A user with this email already exists in Cognito.' });
    }
    console.error('[createAdminUser]', error.name, error.message);
    res.status(500).json({ error: error.message || 'Failed to create user.' });
  }
};

const deleteAdminUser = async (req, res) => {
  try {
    const { email } = req.params;
    await deleteCognitoUser(email);
    res.json({ success: true, message: 'User deleted from Cognito.' });
  } catch (error) {
    console.error('[deleteAdminUser]', error);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
};

const toggleAdminUser = async (req, res) => {
  try {
    const { email } = req.params;
    const { enabled } = req.body;
    if (enabled) {
      await enableCognitoUser(email);
    } else {
      await disableCognitoUser(email);
    }
    res.json({ success: true, message: `User ${enabled ? 'enabled' : 'disabled'}.` });
  } catch (error) {
    console.error('[toggleAdminUser]', error);
    res.status(500).json({ error: 'Failed to update user status.' });
  }
};

const listAdminUsers = async (req, res) => {
  try {
    const result = await listCognitoUsers();
    const users = result.Users.map(u => ({
      username: u.Username,
      status: u.UserStatus,
      enabled: u.Enabled,
      createdAt: u.UserCreateDate,
      email: u.Attributes?.find(a => a.Name === 'email')?.Value,
      firstName: u.Attributes?.find(a => a.Name === 'given_name')?.Value,
      lastName: u.Attributes?.find(a => a.Name === 'family_name')?.Value,
    }));
    res.json({ success: true, users });
  } catch (error) {
    console.error('[listAdminUsers]', error);
    res.status(500).json({ error: 'Failed to list users.' });
  }
};

const listMongoUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select('email firstName lastName role userType isActive createdAt')
      .lean()
    res.json({ success: true, users })
  } catch (error) {
    console.error('[listMongoUsers]', error)
    res.status(500).json({ error: 'Failed to list MongoDB users.' })
  }
};

const deleteMongoUser = async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email)
    const result = await User.deleteOne({ email: email.toLowerCase().trim() })
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'No MongoDB user found with that email.' })
    }
    res.json({ success: true, message: `MongoDB user ${email} deleted.` })
  } catch (error) {
    console.error('[deleteMongoUser]', error)
    res.status(500).json({ error: 'Failed to delete MongoDB user.' })
  }
};

module.exports = {
  login,
  adminLogin,
  cognitoLogin,
  cxoLogin,
  refreshToken,
  logout,
  getMe,
  changePassword,
  updateProfile,
  uploadAvatar,
  getAvatarUploadUrl,
  confirmAvatar,
  createAdminUser,
  deleteAdminUser,
  toggleAdminUser,
  listAdminUsers,
  listMongoUsers,
  deleteMongoUser,
};