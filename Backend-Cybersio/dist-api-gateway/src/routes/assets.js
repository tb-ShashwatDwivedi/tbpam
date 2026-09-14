const express = require('express');
const router = express.Router();
const assetController = require('../controllers/asset.controller');
const { uploadFile } = require('../middleware/uploadMiddleware');

router.post('/create', assetController.createAsset);
router.get('/dataForOtherServices', assetController.dataForOtherServices);
router.post('/bulkImport', assetController.bulkCreateAssets);
router.get('/getAssets', assetController.getAllAssets);
router.delete('/deleteAsset', assetController.deleteAsset);
router.post('/importAssets', uploadFile.single('file'), assetController.importAssets);
router.put('/updateAsset/:asset_id', assetController.updateAsset);
module.exports = router;