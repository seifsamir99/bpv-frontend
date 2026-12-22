// The company's active sites, shared by the LPO and Job Order pages so the
// two dropdowns can't drift apart. `site` is the LPO delivery-site line,
// `project` the full project description printed on both documents, and
// `code` the project code used in Job Order ref numbers (JO/NEMW/<code>/...).
// Leave `code` blank where none is known; the user types it.
export const PREDEFINED_SITES = [
  {
    name: 'Warsan',
    code: 'S108',
    site: 'WARSAN - G+2P+7 RESIDENTIAL TOWER FOR AJMAL REAL ESTATE ON PLOT NO IC3-L-03 - WARSAN 4TH - 624',
    project: 'G+2P+7 RESIDENTIAL TOWER FOR AJMAL REAL ESTATE ON PLOT NO IC3-L-03 - WARSAN 4TH - 624',
  },
  {
    name: 'Wadi Al Safa 3',
    code: '',
    site: 'WADI AL SAFA 3 - G+3 POD +13 FLOORS+ROOF ON PLOT NO 645-7809 WADI AL SAFA 3 FOR MR AHMAD HUSSEIN HUSSEIN ABOU EID',
    project: 'G+3 POD +13 FLOORS+ROOF ON PLOT NO 645-7809 WADI AL SAFA 3 FOR MR AHMAD HUSSEIN HUSSEIN ABOU EID',
  },
  {
    name: 'Nadd Al Shiba',
    code: 'S106',
    site: 'NADD AL SHIBA - G+ 2POD. + 6+ ROOF) PLOT NO. 618-5417 AT NADD AL SHIBA FIRST HUSSEIN HASSAN ABOU EID (S#106)',
    project: 'G+ 2POD. + 6+ ROOF) PLOT NO. 618-5417 AT NADD AL SHIBA FIRST HUSSEIN HASSAN ABOU EID (S#106)',
  },
  {
    name: 'Jedaf',
    code: '',
    site: 'JEDAF - 4P + G+ 6 TYP + 1 R AT AL JEDAF ON PLOT NO. 3260901 FOR SHEIKH MOHAMMED SALEM SULTAN AL QASSIMI',
    project: '4P + G+ 6 TYP + 1 R AT AL JEDAF ON PLOT NO. 3260901 FOR SHEIKH MOHAMMED SALEM SULTAN AL QASSIMI',
  },
];

// The site choices for tagging money paid out (Cheque Writer, BPV lines): the
// LPO sites above plus any project on /projects that isn't one of them. The value
// is the project code where one is known (so /projects counts the line), else the
// site's name. A value already saved that isn't in the list is kept as an option,
// so editing a voucher never drops it silently.
export function siteOptions(projects = [], current = '') {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const used = new Set();
  const out = PREDEFINED_SITES.map((s) => {
    const p = projects.find((pr) => (s.code && pr.code === s.code) || norm(pr.name).includes(norm(s.name)));
    const code = s.code || p?.code || '';
    if (code) used.add(code);
    return { value: code || s.name, label: code ? `${code} – ${s.name}` : s.name };
  });
  projects.forEach((p) => {
    if (p.code && !used.has(p.code)) out.push({ value: p.code, label: `${p.code} – ${p.name}` });
  });
  if (current && !out.some((o) => o.value === current)) out.push({ value: current, label: current });
  return out;
}
