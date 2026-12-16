// Excel import/export
  excel: {
    exportFridges: () => invoke('excel:exportFridges'),
    exportHistory: () => invoke('excel:exportHistory'),
    importSchools: (base64) => invoke('excel:importSchools', base64),
    importFridges: (base64) => invoke('excel:importFridges', base64),
    exportSchools: () => invoke('excel:exportSchools'),
  },