const aisocRouter = require('express').Router();
const aisocController = require('../Controllers/aisoc');

aisocRouter.get('/AverageRarityScore', aisocController.AverageRarityScore);

aisocRouter.get('/RareEventsCount', aisocController.RareEventsCount);

aisocRouter.get('/ExtremelyRareEvents', aisocController.ExtremelyRareEvents);

aisocRouter.get('/RareUsers', aisocController.RareUsers);

aisocRouter.get('/RareProcesses', aisocController.RareProcesses);

aisocRouter.get('/RareHosts', aisocController.RareHosts);

aisocRouter.get('/RareIPs', aisocController.RareIPs);

aisocRouter.get('/HostBaselines', aisocController.HostBaselines);

aisocRouter.get('/IPBaselines', aisocController.IPBaselines);

aisocRouter.get('/ProcessBaselines', aisocController.ProcessBaselines);

aisocRouter.get('/TotalAnomaliesDetected', aisocController.TotalAnomaliesDetected);

aisocRouter.get('/AverageAnomalyScore', aisocController.AverageAnomalyScore);

aisocRouter.get('/HighConfidenceAnomalies', aisocController.HighConfidenceAnomalies);

aisocRouter.get('/TopAnomalousUsers', aisocController.TopAnomalousUsers);

aisocRouter.get('/TopAnomalousHosts', aisocController.TopAnomalousHosts);

aisocRouter.get('/TopAnomalousProcesses', aisocController.TopAnomalousProcesses);

aisocRouter.get('/RiskDistribution', aisocController.RiskDistribution);

aisocRouter.get('/TopRiskUsers', aisocController.TopRiskUsers);

aisocRouter.get('/TopRiskHosts', aisocController.TopRiskHosts);

aisocRouter.get('/TopRiskProcesses', aisocController.TopRiskProcesses);

aisocRouter.get('/TopRiskEntities', aisocController.TopRiskEntities);

aisocRouter.get('/DetectorPerformance', aisocController.DetectorPerformance);

aisocRouter.get('/DetectorCoverage', aisocController.DetectorCoverage);

aisocRouter.get('/AICconfidenceScore', aisocController.AICconfidenceScore);

aisocRouter.get('/DetectionEfficiency', aisocController.DetectionEfficiency);
//login attempts
aisocRouter.get('/LoginAttempts', aisocController.LoginAttempts);

aisocRouter.get('/LoginAttemptsCount', aisocController.LoginAttemptsCount);

aisocRouter.get('/DrillDown', aisocController.DrillDown);

aisocRouter.get('/health',(req,res)=>{  
  res.json({
    status: 'healthy',
    message: 'AI-SOC is running'
  });
});

module.exports = aisocRouter;