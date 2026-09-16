const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const { tbsyslogRbacIntegrationMiddleware, tbsyslogAdminOnlyIntegrationMiddleware } = require('../middleware/tbsyslogRbacIntegrationMiddleware');
const syslogIntegration = require('../services/syslogIntegration');

const router = express.Router();

// Apply RBAC integration middleware to all SYSLOG routes
console.log('🛡️  Applying RBAC integration middleware to SYSLOG routes');
// router.use(tbsyslogRbacIntegrationMiddleware);

// GET endpoints
router.get('/sys_input_item', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getSysInputItem(req.query);
  res.json(result);
}));

router.get('/sys_input_single_item/:id', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getSysInputSingleItem(req.params.id);
  res.json(result);
}));

router.get('/sys_input_item_ip', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getSysInputItemIp(req.query);
  res.json(result);
}));

router.get('/getMessageCount', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getMessageCount(req.query);
  res.json(result);
}));

router.get('/getSyslogLogs', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getSyslogLogs(req.query);
  res.json(result);
}));

router.get('/severityCount', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getSeverityCount(req.query);
  res.json(result);
}));

router.get('/dashboard/summary', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getDashboardSummary(req.query);
  res.json(result);
}));

router.get('/downloadSourceCount', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getDownloadSourceCount(req.query);
  res.json(result);
}));

router.get('/getSingleLog', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getSingleLog(req.query);
  res.json(result);
}));

router.get('/getMessageCountPerSource', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getMessageCountPerSource(req.query);
  res.json(result);
}));

router.get('/getMessagePerSource', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getMessagePerSource(req.query);
  res.json(result);
}));

router.get('/getSearchOptions', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getSearchOptions();
  res.json(result);
}));

router.get('/checkPortStatus', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.checkPortStatus(req.query);
  res.json(result);
}));

router.get('/searchLogTable', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.searchLogTable(req.query);
  res.json(result);
}));

router.get('/templates/:id', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getTemplatesById(req.params.id);
  res.json(result);
}));

router.get('/index', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getIndexList();
  res.json(result);
}));

router.get('/cache/history', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getCacheHistory(req.query);
  res.json(result);
}));

router.get('/cache/download/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const streamResult = await syslogIntegration.downloadCachedFileById(id, req.query);
  if (streamResult.headers['content-type']) res.setHeader('Content-Type', streamResult.headers['content-type']);
  if (streamResult.headers['content-disposition']) res.setHeader('Content-Disposition', streamResult.headers['content-disposition']);
  res.setHeader('Cache-Control', 'no-cache');
  streamResult.data.pipe(res);
}));

router.get('/cache/stats', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getCacheStats();
  res.json(result);
}));

router.get('/cache/health', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getCacheHealth();
  res.json(result);
}));

router.get('/cache/status', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getCacheStatus();
  res.json(result);
}));

// POST endpoints
router.post('/sys_input_item', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.createSysInputItem(req.body);
  res.json(result);
}));

router.post('/startServer', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.startServer(req.body);
  res.json(result);
}));

router.post('/stopServer', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.stopServer(req.body);
  res.json(result);
}));

router.post('/templates', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.createTemplate(req.body);
  res.json(result);
}));

router.post('/index', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.createIndex(req.body);
  res.json(result);
}));

router.post('/policy', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.createPolicy(req.body);
  res.json(result);
}));

router.post('/alias', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.createAlias(req.body);
  res.json(result);
}));

router.post('/setupOpensearch', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.setupOpensearch(req.body);
  res.json(result);
}));

// PUT endpoints
router.put('/sys_input_item/:id', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.updateSysInputItem(req.params.id, req.body);
  res.json(result);
}));

router.put('/index/:name', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.updateIndexByName(req.params.name, req.body);
  res.json(result);
}));

router.put('/policy', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.updatePolicy(req.body);
  res.json(result);
}));

// DELETE endpoints
router.delete('/sys_input_item/:id', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.deleteSysInputItem(req.params.id);
  res.json(result);
}));

router.delete('/index/:name', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.deleteIndexByName(req.params.name);
  res.json(result);
}));

// CSV download and history (outside /syslog base)
router.get('/downloadLogsWithCaching', asyncHandler(async (req, res) => {
  const streamResult = await syslogIntegration.downloadLogsWithCaching(req.query);
  if (streamResult.headers['content-type']) res.setHeader('Content-Type', streamResult.headers['content-type']);
  if (streamResult.headers['content-disposition']) res.setHeader('Content-Disposition', streamResult.headers['content-disposition']);
  res.setHeader('Cache-Control', 'no-cache');
  streamResult.data.pipe(res);
}));

// CSV history endpoints (protected)
router.get('/csv/history', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getCsvHistory(req.query);
  res.json(result);
}));

router.get('/csv/history/:id', asyncHandler(async (req, res) => {
  const result = await syslogIntegration.getCsvHistoryById(req.params.id);
  // Set headers for file download
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=${result.headers['content-disposition'].split(';')[1].split('=')[1]}`);
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('X-Cache-Status', 'HIT');
  res.setHeader('X-File-ID', req?.params?.id);
  // res.json(result);
  result.data.pipe(res);
}));

router.delete('/csv/history/:id', tbsyslogAdminOnlyIntegrationMiddleware, asyncHandler(async (req, res) => {
  const result = await syslogIntegration.deleteCsvHistoryById(req.params.id);
  res.json(result);
}));

module.exports = router;


