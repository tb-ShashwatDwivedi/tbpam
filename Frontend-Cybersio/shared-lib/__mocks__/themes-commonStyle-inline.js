// Simple mock for themes/commonStyle
module.exports = {
  default: {
    noDataFound: 'no-data-found-class',
    noDataFoundIcon: 'no-data-found-icon-class',
    noDataFoundStyle2: 'no-data-found-style2-class',
    linkText: { color: 'blue' },
    notes__ul: { listStyle: 'none' },
    customTooltip: 'custom-tooltip-class'
  },
  useCommonStyle: jest.fn(() => ({
    noDataFound: 'no-data-found-class',
    noDataFoundIcon: 'no-data-found-icon-class',
    noDataFoundStyle2: 'no-data-found-style2-class'
  }))
};
