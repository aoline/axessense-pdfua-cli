const PDFDocument = require('pdfkit');
const fs = require('fs');

const doc = new PDFDocument();
doc.pipe(fs.createWriteStream('valid_test.pdf'));

doc.fontSize(25).text('Hello World!', 100, 100);

doc.end();
console.log('Generated valid_test.pdf');
