const ReportService = require('../services/reportService');

const generateSalesReport = async (req, res) => {
  try {
    const { startDate, endDate, customerId, format = 'json' } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ 
        error: 'Start date and end date are required' 
      });
    }

    const report = await ReportService.generateSalesReport(
      startDate, 
      endDate, 
      customerId
    );

    if (format === 'csv') {
      // Convert to CSV format
      const csvData = convertToCSV(report);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=sales-report.csv');
      return res.send(csvData);
    }

    res.json({
      message: 'Sales report generated successfully',
      report
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const generateCustomerReport = async (req, res) => {
  try {
    const { startDate, endDate, format = 'json' } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ 
        error: 'Start date and end date are required' 
      });
    }

    const report = await ReportService.generateCustomerReport(startDate, endDate);

    if (format === 'csv') {
      const csvData = convertToCSV(report);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=customer-report.csv');
      return res.send(csvData);
    }

    res.json({
      message: 'Customer report generated successfully',
      report
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const generateInventoryReport = async (req, res) => {
  try {
    const { format = 'json' } = req.query;

    const report = await ReportService.generateInventoryReport();

    if (format === 'csv') {
      const csvData = convertToCSV(report);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=inventory-report.csv');
      return res.send(csvData);
    }

    res.json({
      message: 'Inventory report generated successfully',
      report
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const generateOrderStatusReport = async (req, res) => {
  try {
    const { startDate, endDate, format = 'json' } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ 
        error: 'Start date and end date are required' 
      });
    }

    const report = await ReportService.generateOrderStatusReport(startDate, endDate);

    if (format === 'csv') {
      const csvData = convertToCSV(report);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=order-status-report.csv');
      return res.send(csvData);
    }

    res.json({
      message: 'Order status report generated successfully',
      report
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Helper function to convert JSON to CSV
const convertToCSV = (data) => {
  // Simple CSV conversion - can be enhanced based on needs
  if (!data || typeof data !== 'object') {
    return '';
  }

  const flattenObject = (obj, prefix = '') => {
    let result = {};
    for (let key in obj) {
      if (obj[key] !== null && typeof obj[key] === 'object' && !Array.isArray(obj[key])) {
        Object.assign(result, flattenObject(obj[key], prefix + key + '.'));
      } else {
        result[prefix + key] = obj[key];
      }
    }
    return result;
  };

  const flattened = flattenObject(data);
  const headers = Object.keys(flattened).join(',');
  const values = Object.values(flattened).map(val => 
    typeof val === 'string' ? `"${val}"` : val
  ).join(',');

  return `${headers}\n${values}`;
};

module.exports = {
  generateSalesReport,
  generateCustomerReport,
  generateInventoryReport,
  generateOrderStatusReport
};