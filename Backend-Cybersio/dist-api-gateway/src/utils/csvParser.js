const csv = require('csv-parser');
const { Readable } = require('stream');

const csvParser = {};

csvParser.parseCsvFile = (file) => {
  return new Promise((resolve, reject) => {
    try {
      if (!file || !file.buffer) {
        return reject(new Error("Invalid file input"));
      }

      const results = [];
      const stream = Readable.from(file.buffer);

      stream
        .pipe(csv({
          mapHeaders: ({ header }) => header.trim()
        }))
        .on("data", (row) => {
          results.push(row);
        })
        .on("error", (err) => {
          return reject(err); 
        })
        .on("end", () => {
          resolve(results);
        });

    } catch (err) {
      reject(err);
    }
  });
};

module.exports = csvParser;