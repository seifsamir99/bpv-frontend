// The BPV voucher as Newell prints it (the print icon on /bpv). Shared by the BPV
// cards, the BPV editor and the Cheque Writer's "Print BPV", so there is one design.
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function printVoucher(voucher) {
  const lineItems = voucher.lineItems || [];
  const typeColor = voucher.pdcType === 'PDC' ? '#90EE90' : '#FFB6C1';

  // Generate line items rows
  const lineItemsHtml = lineItems.map((item, idx) => `
    <tr>
      <td style="text-align: center;">${idx + 1}</td>
      <td>${esc(item.description)}</td>
      <td>${esc(item.companyName)}</td>
      <td style="text-align: center;">${item.chequeNo || ''}</td>
      <td style="text-align: center;">${item.chequeDate || ''}</td>
      <td style="text-align: right;">${item.debit?.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || ''}</td>
      <td style="text-align: right;">${item.credit?.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || ''}</td>
    </tr>
  `).join('');

  // Add empty rows to fill space (minimum 5 rows)
  const emptyRowsCount = Math.max(0, 5 - lineItems.length);
  const emptyRowsHtml = Array(emptyRowsCount).fill(`
    <tr>
      <td>&nbsp;</td>
      <td></td>
      <td></td>
      <td></td>
      <td></td>
      <td></td>
      <td></td>
    </tr>
  `).join('');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
  iframeDoc.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>BPV #${voucher.bpvNo || voucher.id}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: Arial, sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; font-size: 12px; }
        .voucher { border: 2px solid #333; }
        .title { text-align: center; font-size: 18px; font-weight: bold; padding: 15px; border-bottom: 1px solid #333; }
        .header-section { display: flex; border-bottom: 1px solid #333; }
        .company-info { flex: 1; padding: 10px 15px; border-right: 1px solid #333; }
        .company-info h2 { font-size: 14px; margin-bottom: 5px; }
        .company-info p { font-size: 11px; margin: 2px 0; }
        .bpv-info { width: 200px; }
        .bpv-info table { width: 100%; border-collapse: collapse; }
        .bpv-info td { padding: 8px 10px; border-bottom: 1px solid #333; }
        .bpv-info td:first-child { font-weight: bold; border-right: 1px solid #333; width: 60px; }
        .bpv-info tr:last-child td { border-bottom: none; }
        .type-badge { display: inline-block; padding: 2px 8px; border-radius: 3px; font-weight: bold; }
        .items-table { width: 100%; border-collapse: collapse; }
        .items-table th { background: #f0f0f0; font-weight: bold; padding: 8px 5px; border: 1px solid #333; font-size: 11px; }
        .items-table td { padding: 8px 5px; border: 1px solid #333; font-size: 11px; }
        .total-row td { background: #FFFF00; font-weight: bold; }
        .signature-section { display: flex; padding: 20px; border-top: 1px solid #333; }
        .signature-box { flex: 1; text-align: center; padding: 10px; }
        .signature-line { border-top: 1px solid #333; width: 150px; margin: 40px auto 5px; }
        @media print {
          body { padding: 10px; }
          .voucher { border-width: 1px; }
        }
      </style>
    </head>
    <body>
      <div class="voucher">
        <div class="title">BANK PAYMENT VOUCHER</div>

        <div class="header-section">
          <div class="company-info">
            <h2>NEWELL ELECTROMECHANICAL WORKS LLC</h2>
            <p>TRN : 100280024900003</p>
            <p>P.O BOX -88593  DUBAI  UNITED ARAB EMIRATES</p>
            <p>TEL 04 -8843367</p>
          </div>
          <div class="bpv-info">
            <table>
              <tr>
                <td>BPV NO</td>
                <td>${voucher.bpvNo || voucher.id} <span class="type-badge" style="background: ${typeColor};">${voucher.pdcType || 'PDC'}</span></td>
              </tr>
              <tr>
                <td>Date</td>
                <td>${voucher.date || ''}</td>
              </tr>
            </table>
          </div>
        </div>

        <table class="items-table">
          <thead>
            <tr>
              <th style="width: 50px;">SR.NO</th>
              <th style="width: 200px;">DESCRIPTION</th>
              <th>COMPANY NAME</th>
              <th style="width: 70px;">CHQ</th>
              <th style="width: 90px;">CHQ DATE</th>
              <th style="width: 90px;">DEBIT</th>
              <th style="width: 80px;">CREDIT</th>
            </tr>
          </thead>
          <tbody>
            ${lineItemsHtml}
            ${emptyRowsHtml}
            <tr class="total-row">
              <td colspan="5" style="text-align: right; padding-right: 20px;">TOTAL AMOUNT AED:</td>
              <td style="text-align: right;">${voucher.totalAmount?.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}</td>
              <td></td>
            </tr>
          </tbody>
        </table>

        <div class="signature-section">
          <div class="signature-box">
            <div class="signature-line"></div>
            <div>Received By</div>
          </div>
          <div class="signature-box">
            <div class="signature-line"></div>
            <div>Approved By</div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
  iframeDoc.close();
  iframe.contentWindow.focus();
  iframe.contentWindow.print();
  setTimeout(() => document.body.removeChild(iframe), 1000);
}
