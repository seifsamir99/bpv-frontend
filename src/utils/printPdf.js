// Open the browser's print dialog on a PDF we already hold as a Blob.
// The frame must stay in the page while the dialog is open (Chrome reads the
// PDF from it), so it is cleared by the next print rather than on a timer.
let current = null;

const clear = () => {
  if (!current) return;
  current.frame.remove();
  URL.revokeObjectURL(current.url);
  current = null;
};

export function printPdf(blob) {
  clear();
  const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
  const frame = document.createElement('iframe');
  // Off-screen, not display:none: a hidden frame never loads the PDF viewer.
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;';
  frame.onload = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      // Browsers that won't print a framed PDF: show it, the user prints from there.
      window.open(url, '_blank');
    }
  };
  current = { frame, url };
  frame.src = url;
  document.body.appendChild(frame);
}
