const User = require('../models/User');
const TestUser = require('../models/TestUser');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Customer = require('../models/Customer');
const Vendor = require('../models/Vendor');
const { generateTokens } = require('../config/auth');
const { logAudit } = require('../services/auditService');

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
    if (identifier === adminEmail && password === adminPassword) {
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

    // Fallback: check TestUser collection (internal test accounts, invisible to customers)
    if (!user) {
      const testUser = await TestUser.findOne({ email: identifier.toLowerCase().trim(), isActive: true }).populate('customerId');
      if (testUser) {
        const isMatch = await testUser.comparePassword(password);
        if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials' });
        // Validate loginType against test user's role — same behaviour as normal users
        if (loginType && loginType !== 'vendor') {
          const expectedRole = loginType === 'central' ? 'central_admin' : 'branch_admin';
          if (testUser.role !== expectedRole) {
            const label = loginType === 'central' ? 'Central Admin' : 'Branch Admin';
            return res.status(401).json({ success: false, message: `This account is not a ${label}. Please use the correct login type.` });
          }
        }
        testUser.lastLogin = new Date();
        await testUser.save();
        const { accessToken, refreshToken } = generateTokens(testUser._id);
        const testUserResponse = {
          id: testUser._id,
          email: testUser.email,
          firstName: testUser.firstName,
          lastName: testUser.lastName,
          name: `${testUser.firstName} ${testUser.lastName}`.trim(),
          role: testUser.role,
          userType: testUser.role,
          displayRole: testUser.role === 'central_admin' ? 'Central Admin (Test)' : 'Branch Admin (Test)',
          customerId: testUser.customerId?._id || testUser.customerId,
          companyName: testUser.customerId?.companyName || null,
          clientHandle: testUser.customerId?.clientHandle || null,
          logoUrl: testUser.customerId?.logoUrl || null,
          branchId: testUser.branchId || null,
          branchName: null,
          tag: 'test_user',
          canApproveOrders: testUser.role === 'central_admin',
          canCreateBranches: false,
          mustChangePassword: false,
          byvEnabled: testUser.customerId?.settings?.byvEnabled || false
        };
        // Resolve branch name + parent company details — same as normal branch users
        if (testUser.branchId) {
          try {
            const branch = await Customer.findById(testUser.branchId).populate('parentCustomerId', 'companyName clientHandle logoUrl settings');
            if (branch) {
              testUserResponse.branchName = branch.branchName || branch.companyName || null;
              if (branch.parentCustomerId) {
                testUserResponse.companyName = branch.parentCustomerId.companyName || testUserResponse.companyName;
                testUserResponse.clientHandle = branch.parentCustomerId.clientHandle || testUserResponse.clientHandle;
                testUserResponse.logoUrl = branch.parentCustomerId.logoUrl || testUserResponse.logoUrl;
                testUserResponse.byvEnabled = branch.parentCustomerId.settings?.byvEnabled || false;
              }
            }
          } catch { /* non-fatal */ }
        } else if (testUser.customerId) {
          // customerId may itself be a branch document (no branchId set) — resolve parent
          try {
            const custId = testUser.customerId?._id || testUser.customerId;
            const customer = await Customer.findById(custId)
              .select('companyName branchName customerType parentCustomerId clientHandle logoUrl settings')
              .populate('parentCustomerId', 'companyName clientHandle logoUrl settings');
            if (customer && customer.customerType === 'branch' && customer.parentCustomerId) {
              testUserResponse.branchName = customer.branchName || customer.companyName || null;
              testUserResponse.companyName = customer.parentCustomerId.companyName || testUserResponse.companyName;
              testUserResponse.clientHandle = customer.parentCustomerId.clientHandle || testUserResponse.clientHandle;
              testUserResponse.logoUrl = customer.parentCustomerId.logoUrl || testUserResponse.logoUrl;
              testUserResponse.byvEnabled = customer.parentCustomerId.settings?.byvEnabled || false;
              testUserResponse.customerId = customer.parentCustomerId._id;
              testUserResponse.branchId = customer._id;
            }
          } catch { /* non-fatal */ }
        }
        return res.json({
          success: true,
          message: 'Login successful',
          token: accessToken,
          isTestUser: true,
          user: testUserResponse,
          accessToken,
          refreshToken
        });
      }
    }

    console.log(`[Login] identifier=${identifier}, role=${user?.role}, isActive=${user?.isActive}`);

    if (!user || !user.isActive) {
      // Can't log — no customerId resolvable for unknown identifier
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
        user.lockUntil = Date.now() + 30 * 60 * 1000;
      }
      await user.save();

      // Resolve customerId for branch users
      const failCustomerId = user.customerId?._id || user.customerId;
      if (failCustomerId) {
        // For branch users, resolve root client
        let rootCustomerId = failCustomerId;
        if (user.branchId) {
          try {
            const branch = await Customer.findById(user.branchId?._id || user.branchId).select('parentCustomerId');
            if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
          } catch { /* non-fatal */ }
        }
        logAudit({
          customerId: rootCustomerId,
          branchId: user.branchId?._id || user.branchId || null,
          actor: { id: user._id.toString(), name: `${user.firstName} ${user.lastName}`.trim(), role: user.role, email: user.email },
          category: 'auth',
          action: 'auth.login.failed',
          description: `Login failed for ${user.email || user.username} — invalid password`,
          entityType: null,
          ipAddress: req.ip,
          status: 'failed',
          errorMessage: 'Invalid password'
        });
      }
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Reset login attempts on successful login
    user.loginAttempts = 0;
    user.lockUntil = undefined;
    user.lastLogin = new Date();
    await user.save();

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

    // Audit successful login (only for client users, not vendors)
    if (user.role !== 'vendor') {
      const loginCustomerId = user.customerId?._id || user.customerId;
      if (loginCustomerId) {
        let rootCustomerId = loginCustomerId;
        if (user.branchId) {
          try {
            const branch = await Customer.findById(user.branchId?._id || user.branchId).select('parentCustomerId');
            if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
          } catch { /* non-fatal */ }
        }
        logAudit({
          customerId: rootCustomerId,
          branchId: user.branchId?._id || user.branchId || null,
          actor: { id: user._id.toString(), name: `${user.firstName} ${user.lastName}`.trim(), role: user.role, email: user.email },
          category: 'auth',
          action: 'auth.login.success',
          description: `${user.firstName} ${user.lastName} (${user.role.replace('_', ' ')}) logged in`,
          ipAddress: req.ip,
          status: 'success'
        });
      }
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
  // Audit logout first (awaited — logout is not perf-sensitive and we need the write to complete
  // before the response is sent, otherwise the page navigation aborts the fire-and-forget write)
  if (req.user && req.user.role !== 'vendor') {
    const logoutCustomerId = req.user.customerId?._id || req.user.customerId;
    if (logoutCustomerId) {
      try {
        let rootCustomerId = logoutCustomerId;
        const branchId = req.user.branchId?._id || req.user.branchId || null;
        if (branchId) {
          const branch = await Customer.findById(branchId).select('parentCustomerId');
          if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
        }
        const AuditLog = require('../models/AuditLog');
        await AuditLog.create({
          customerId: rootCustomerId,
          branchId: branchId || null,
          actorId: req.user._id?.toString() || null,
          actorName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'User',
          actorRole: req.user.role || 'system',
          actorEmail: req.user.email || null,
          category: 'auth',
          action: 'auth.logout',
          description: `${req.user.firstName || 'User'} ${req.user.lastName || ''} logged out`.trim(),
          ipAddress: req.ip,
          status: 'success'
        });
      } catch (err) {
        console.error('[AuditLog] logout write failed:', err.message);
      }
    }
  }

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

    // Audit: profile update
    const profileCustomerId = user.customerId?._id || user.customerId;
    if (profileCustomerId) {
      let rootCustomerId = profileCustomerId;
      const branchId = user.branchId?._id || user.branchId || null;
      if (branchId) {
        try {
          const branch = await Customer.findById(branchId).select('parentCustomerId');
          if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
        } catch { /* non-fatal */ }
      }
      const changedFields = Object.keys(updateData);
      logAudit({
        customerId: rootCustomerId,
        branchId,
        actor: { id: user._id.toString(), name: `${user.firstName} ${user.lastName}`.trim(), role: user.role, email: user.email },
        category: 'user',
        action: 'user.profile_updated',
        description: `${user.firstName} ${user.lastName} updated their profile — fields: ${changedFields.join(', ')}`,
        entityType: 'user',
        entityId: user._id,
        entityRef: user.email,
        metadata: { changedFields }
      });
    }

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
    const { uploadToS3 } = require('../services/s3Storage'); // s3Storage loaded lazily — optional service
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
    const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3'); // AWS SDK loaded lazily — optional
    const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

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

    // Audit: profile picture changed
    const avatarCustomerId = user.customerId?._id || user.customerId;
    if (avatarCustomerId) {
      let rootCustomerId = avatarCustomerId;
      const branchId = user.branchId?._id || user.branchId || null;
      if (branchId) {
        try {
          const branch = await Customer.findById(branchId).select('parentCustomerId');
          if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
        } catch { /* non-fatal */ }
      }
      logAudit({
        customerId: rootCustomerId,
        branchId,
        actor: { id: user._id.toString(), name: `${user.firstName} ${user.lastName}`.trim(), role: user.role, email: user.email },
        category: 'user',
        action: 'user.profile_picture_changed',
        description: `${user.firstName} ${user.lastName} updated their profile picture`,
        entityType: 'user',
        entityId: user._id,
        entityRef: user.email
      });
    }

    res.json({ success: true, profileImage: user.profileImage });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update avatar' });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'currentPassword and newPassword are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    const userId = req.user._id?.toString();
    const user = await User.findById(userId).select('+password');
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isMatch = await bcrypt.compare(currentPassword, user.password || '');
    if (!isMatch) return res.status(401).json({ error: 'Current password is incorrect' });

    const newHash = await bcrypt.hash(newPassword, 12);
    await User.findByIdAndUpdate(
      userId,
      { $set: { password: newHash, mustChangePassword: false, passwordSetAt: new Date() } }
    );

    // Audit: self password change
    const pwCustomerId = user.customerId?._id || user.customerId;
    if (pwCustomerId) {
      let rootCustomerId = pwCustomerId;
      if (user.branchId) {
        try {
          const branch = await Customer.findById(user.branchId?._id || user.branchId).select('parentCustomerId');
          if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
        } catch { /* non-fatal */ }
      }
      logAudit({
        customerId: rootCustomerId,
        branchId: user.branchId?._id || user.branchId || null,
        actor: { id: user._id.toString(), name: `${user.firstName} ${user.lastName}`.trim(), role: user.role, email: user.email },
        category: 'user',
        action: 'user.password_changed',
        description: `${user.firstName} ${user.lastName} changed their own password`,
        entityType: 'user',
        entityId: user._id,
        entityRef: user.email
      });
    }

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    console.error('[changePassword] error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
};

const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@tradenxt.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'tradenxt123';
    if (email !== adminEmail || password !== adminPassword) {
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

module.exports = {
  login,
  adminLogin,
  cxoLogin,
  refreshToken,
  logout,
  getMe,
  changePassword,
  updateProfile,
  uploadAvatar,
  getAvatarUploadUrl,
  confirmAvatar
};