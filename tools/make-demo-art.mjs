// Draws the demo product illustrations. Replace them with real photographs before launch.
// Usage: node tools/make-demo-art.mjs   (needs Playwright's Chromium: npx playwright install chromium)
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const DENIM = {
  indigo: ['#2b4a6f', '#6f8fb3'],
  mid: ['#4f7299', '#9db8d2'],
  light: ['#8faac4', '#d5e1ec'],
  black: ['#2a2d34', '#5c626e'],
  deep: ['#1c3452', '#4f7197'],
  pale: ['#b5c7d8', '#e9f0f6'],
};
const THREAD = '#d3a05c',
  LEATHER = '#a8743f',
  METAL = '#c9a26a';
let uid = 0;

const twills = Object.entries(DENIM)
  .map(
    ([k, [base, weft]]) => `
<pattern id="tw-${k}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-62)"><rect width="7" height="7" fill="${base}"/><rect width="7" height="2.3" fill="${weft}" opacity=".42"/><rect y="4.6" width="3.2" height="1" fill="#0a1626" opacity=".28"/></pattern>`,
  )
  .join('');
const defs = `<defs>${twills}
<filter id="noise" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9 .35" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.5 -.62"/></filter>
<filter id="cloud" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .011" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.6 -1.1"/></filter>
<filter id="b6"><feGaussianBlur stdDeviation="6"/></filter><filter id="b14"><feGaussianBlur stdDeviation="14"/></filter><filter id="b30" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="26"/></filter>
<linearGradient id="shade" x1="0" x2="1" y1="0" y2=".5"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#050d18" stop-opacity=".42"/></linearGradient>
<linearGradient id="leather" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#bd8850"/><stop offset="1" stop-color="#8d5c2e"/></linearGradient></defs>`;

/** A piece of denim: twill weave, worn fading, slub noise, edge shadow and side light, clipped to a path. */
function panel(d, k = 'indigo', { fade = [500, 560, 260], shade = true } = {}) {
  const id = `p${uid++}`;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><radialGradient id="${id}f" gradientUnits="userSpaceOnUse" cx="${fade[0]}" cy="${fade[1]}" r="${fade[2]}"><stop offset="0" stop-color="#e8f0f7" stop-opacity=".34"/><stop offset="1" stop-color="#e8f0f7" stop-opacity="0"/></radialGradient>
<g clip-path="url(#${id})"><path d="${d}" fill="url(#tw-${k})"/><rect x="-600" y="-200" width="2400" height="1500" filter="url(#cloud)" opacity=".2"/><rect x="-600" y="-200" width="2400" height="1500" fill="url(#${id}f)"/><rect x="0" y="0" width="1000" height="1000" filter="url(#noise)" opacity=".28"/>
${shade ? `<path d="${d}" fill="url(#shade)"/>` : ''}<path d="${d}" fill="none" stroke="#07111f" stroke-width="22" opacity=".4" filter="url(#b6)"/><path d="${d}" fill="none" stroke="#fff" stroke-width="2.5" opacity=".22"/></g>`;
}
const stitch = (d, w = 3.6) =>
  `<path d="${d}" fill="none" stroke="#07111f" stroke-width="${w + 2}" opacity=".35" transform="translate(1.5 2)" stroke-dasharray="13 7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${THREAD}" stroke-width="${w}" stroke-dasharray="13 7" stroke-linecap="round"/>`;
const strap = (d, k, w = 46) =>
  `<path d="${d}" fill="none" stroke="#07111f" stroke-width="${w + 5}" opacity=".5"/><path d="${d}" fill="none" stroke="url(#tw-${k})" stroke-width="${w}"/><path d="${d}" fill="none" stroke="#07111f" stroke-width="${w}" opacity=".12"/><path d="${d}" fill="none" stroke="${THREAD}" stroke-width="3" stroke-dasharray="12 7" stroke-linecap="round" opacity=".95"/>`;
const rivet = (x, y, r = 9) =>
  `<circle cx="${x + 2}" cy="${y + 3}" r="${r}" fill="#07111f" opacity=".5"/><circle cx="${x}" cy="${y}" r="${r}" fill="${METAL}"/><circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="#8b6a38"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.22}" fill="#fff3d9"/>`;
const label = (x, y, w = 104, h = 62) =>
  `<rect x="${x + 3}" y="${y + 4}" width="${w}" height="${h}" rx="4" fill="#07111f" opacity=".4"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#leather)"/><rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" rx="2" fill="none" stroke="#f0d3a3" stroke-width="2" stroke-dasharray="7 5"/><path d="M${x + w * 0.3} ${y + h * 0.42}h${w * 0.4}M${x + w * 0.36} ${y + h * 0.6}h${w * 0.28}" stroke="#5f3b1a" stroke-width="4"/>`;
const zip = (x1, y1, x2, y2) =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#131c28" stroke-width="17" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${METAL}" stroke-width="8" stroke-dasharray="4 4"/><rect x="${x1 + 14}" y="${y1 - 9}" width="20" height="18" rx="4" fill="${METAL}"/><rect x="${x1 + 20}" y="${y1 + 6}" width="9" height="34" rx="4" fill="${METAL}" stroke="#7d5d2f" stroke-width="1.5"/>`;
/** A real back pocket from a pair of jeans. */
const pocket = (x, y, w, h, k) => {
  const d = `M${x} ${y}H${x + w}V${y + h * 0.76}L${x + w / 2} ${y + h}L${x} ${y + h * 0.76}Z`;
  const i = 11;
  return (
    `<path d="${d}" fill="#07111f" opacity=".45" transform="translate(4 8)" filter="url(#b6)"/>` +
    panel(d, k, { fade: [x + w / 2, y + h * 0.45, w * 0.55] }) +
    stitch(
      `M${x + i} ${y + 24}V${y + h * 0.76 - 6}L${x + w / 2} ${y + h - i - 2}L${x + w - i} ${y + h * 0.76 - 6}V${y + 24}`,
    ) +
    stitch(`M${x + 6} ${y + 16}H${x + w - 6}`) +
    stitch(`M${x + 6} ${y + 27}H${x + w - 6}`) +
    stitch(`M${x + i + 4} ${y + h * 0.66}L${x + w - i - 4} ${y + h * 0.36}`) +
    stitch(`M${x + i + 4} ${y + h * 0.73}L${x + w - i - 4} ${y + h * 0.43}`) +
    rivet(x + 14, y + 14, 8) +
    rivet(x + w - 14, y + 14, 8)
  );
};
const ground = (cx = 500, y = 890, rx = 330) =>
  `<ellipse cx="${cx + 14}" cy="${y}" rx="${rx}" ry="26" fill="#1b2430" opacity=".5" filter="url(#b30)"/>`;

const patches = [
  'indigo',
  'light',
  'mid',
  'deep',
  'pale',
  'mid',
  'black',
  'light',
  'indigo',
  'pale',
  'deep',
  'mid',
  'light',
  'indigo',
  'mid',
  'black',
  'pale',
  'deep',
];
const bags = {
  tote: (k = 'indigo') =>
    strap('M352 420C352 90 648 90 648 420', k, 40).replaceAll('opacity=".95"', 'opacity=".5"') +
    panel('M236 372H764L800 862Q800 888 772 888H228Q200 888 200 862Z', k) +
    strap('M352 470V380C352 170 648 170 648 380V470', k, 44) +
    rivet(352, 462) +
    rivet(648, 462) +
    stitch('M244 396H756') +
    stitch('M242 410H758') +
    stitch('M214 820H786') +
    pocket(385, 500, 230, 268, k === 'light' ? 'mid' : 'mid') +
    label(668, 432, 78, 48),
  sling: (k = 'indigo') =>
    strap('M318 260C250 60 560 -60 860 -120', k, 40) +
    strap('M690 830C900 700 960 300 1010 120', k, 40) +
    panel('M350 230H650Q716 230 716 300V800Q716 872 650 872H350Q284 872 284 800V300Q284 230 350 230Z', k, {
      fade: [480, 620, 230],
    }) +
    zip(330, 318, 670, 318) +
    panel('M306 420H694V792Q694 850 640 850H360Q306 850 306 792Z', k === 'black' ? 'black' : 'mid', {
      fade: [470, 640, 200],
    }) +
    zip(340, 452, 660, 452) +
    stitch('M500 482V700Q500 790 396 806') +
    stitch('M514 482V704Q514 802 398 820') +
    stitch('M320 482V788Q322 836 364 836H636Q678 836 680 788V482') +
    label(566, 720, 88, 54) +
    rivet(500, 812, 8),
  patchHandbag: () => {
    const shape = 'M250 400H750L812 836Q816 880 772 880H228Q184 880 188 836Z';
    let g = `<clipPath id="ph"><path d="${shape}"/></clipPath><g clip-path="url(#ph)">`;
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 6; c++) {
        const x = 170 + c * 112,
          y = 398 + r * 122;
        g += panel(`M${x} ${y}h112v122h-112Z`, patches[(r * 5 + c * 3 + r * c) % patches.length], {
          fade: [x + 56, y + 60, 80],
          shade: false,
        });
      }
    for (let r = 1; r < 4; r++) g += stitch(`M170 ${398 + r * 122 - 7}H840`);
    for (let c = 1; c < 6; c++) g += stitch(`M${170 + c * 112 + 7} 398V890`);
    g += `<path d="${shape}" fill="url(#shade)"/><path d="${shape}" fill="none" stroke="#07111f" stroke-width="26" opacity=".45" filter="url(#b6)"/></g>`;
    return (
      strap('M372 420C372 180 628 180 628 420', 'deep', 34) +
      g +
      panel('M242 372H758L764 424H236Z', 'deep', { fade: [500, 398, 200] }) +
      stitch('M250 384H750') +
      stitch('M248 412H752') +
      strap('M372 440C372 220 628 220 628 440', 'indigo', 36) +
      rivet(372, 432) +
      rivet(628, 432) +
      label(462, 398, 76, 40)
    );
  },
  laptop: (k = 'indigo') =>
    strap('M190 440C60 200 330 40 500 40S940 200 810 440', 'black', 26) +
    strap('M396 340C396 210 604 210 604 340', k, 38) +
    panel('M176 330H824Q868 330 868 374V800Q868 848 820 848H180Q132 848 132 800V374Q132 330 176 330Z', k, {
      fade: [430, 560, 330],
    }) +
    zip(180, 366, 820, 366) +
    panel('M164 520H836V800Q836 822 814 822H186Q164 822 164 800Z', k === 'black' ? 'black' : 'mid', {
      fade: [420, 660, 280],
    }) +
    stitch('M172 536H828') +
    stitch('M172 550H828') +
    stitch('M500 552V816') +
    stitch('M514 552V816') +
    panel('M132 740L232 848H180Q132 848 132 800Z', 'deep') +
    panel('M868 740L768 848H820Q868 848 868 800Z', 'deep') +
    stitch('M142 762L222 840') +
    stitch('M858 762L778 840') +
    strap('M396 430V350C396 240 604 240 604 350V430', k, 40) +
    rivet(396, 424) +
    rivet(604, 424) +
    label(690, 440, 96, 54),
  backpack: (k = 'mid') =>
    strap('M300 330C170 420 170 740 262 850', 'deep', 50) +
    strap('M700 330C830 420 830 740 738 850', 'deep', 50) +
    strap('M430 190C430 90 570 90 570 190', 'deep', 30) +
    panel('M500 150C700 150 752 260 752 420V820Q752 884 690 884H310Q248 884 248 820V420C248 260 300 150 500 150Z', k, {
      fade: [470, 400, 260],
    }) +
    stitch('M286 480C270 290 340 196 500 196S730 290 714 480') +
    zip(300, 486, 700, 486) +
    `<path d="M292 560H708V800Q708 852 660 852H340Q292 852 292 800Z" fill="#07111f" opacity=".5" transform="translate(0 8)" filter="url(#b6)"/>` +
    panel('M292 540H708V796Q708 850 656 850H344Q292 850 292 796Z', k === 'black' ? 'black' : 'indigo', {
      fade: [470, 690, 200],
    }) +
    pocket(410, 580, 180, 214, k) +
    stitch('M306 556H694') +
    stitch('M306 570V792Q306 836 348 836H652Q694 836 694 792V570') +
    rivet(306, 556, 8) +
    rivet(694, 556, 8) +
    label(446, 350, 108, 60),
  travel: (k = 'mid') =>
    strap('M150 470C120 180 360 60 560 70S900 220 850 470', 'black', 24) +
    panel(
      'M190 400C190 350 230 340 280 340H720C770 340 810 350 810 400L872 790Q880 868 806 868H194Q120 868 128 790Z',
      k,
      { fade: [500, 520, 320] },
    ) +
    zip(270, 372, 730, 372) +
    panel('M150 690H850L872 790Q880 868 806 868H194Q120 868 128 790Z', 'deep', { fade: [500, 780, 260] }) +
    stitch('M152 706H848') +
    stitch('M150 720H850') +
    strap('M340 850V430C340 230 660 230 660 430V850', 'indigo', 48) +
    stitch('M322 850V430') +
    stitch('M678 850V430') +
    rivet(340, 560) +
    rivet(660, 560) +
    rivet(340, 680) +
    rivet(660, 680) +
    label(440, 520, 120, 68),
  crossbody: (k = 'light') =>
    strap('M206 470C120 120 420 -40 500 -40S880 120 794 470', k, 30) +
    panel('M230 400H770Q812 400 812 442V730Q812 846 696 846H304Q188 846 188 730V442Q188 400 230 400Z', k) +
    `<path d="M188 400H812V560Q700 716 500 716T188 560Z" fill="#07111f" opacity=".5" transform="translate(0 12)" filter="url(#b6)"/>` +
    panel('M214 380H786Q820 380 820 414V548Q704 704 500 704T180 548V414Q180 380 214 380Z', k === 'light' ? 'mid' : k, {
      fade: [470, 500, 230],
    }) +
    stitch('M196 542Q310 688 500 688T804 542') +
    stitch('M196 526Q316 670 500 670T804 526') +
    stitch('M200 398H800') +
    rivet(500, 640, 15) +
    rivet(212, 440) +
    rivet(788, 440) +
    label(640, 760, 88, 48),
  shopper: (k = 'light') =>
    strap('M356 380C356 60 644 60 644 380', k, 34) +
    panel('M212 340H788L806 880H194Z', k, { fade: [500, 600, 320] }) +
    stitch('M218 362H782') +
    stitch('M218 376H782') +
    strap('M356 870V360C356 110 644 110 644 360V870', k, 40) +
    stitch('M500 380V876', 3) +
    rivet(356, 378, 8) +
    rivet(644, 378, 8) +
    stitch('M204 850H796') +
    label(454, 560, 92, 56),
  pouch: (k = 'light') =>
    panel('M210 470Q210 430 250 430H750Q790 430 790 470L826 780Q832 846 764 846H236Q168 846 174 780Z', k, {
      fade: [450, 600, 280],
    }) +
    zip(224, 452, 780, 452) +
    panel('M196 690H810L826 780Q832 846 764 846H236Q168 846 174 780Z', 'deep', { fade: [500, 770, 220] }) +
    stitch('M198 704H806') +
    stitch('M196 718H808') +
    stitch('M214 500H784') +
    strap('M206 476C120 470 110 560 176 590', 'deep', 26) +
    rivet(208, 484) +
    label(610, 560, 104, 62),
  stripTote: () => {
    const shape = 'M206 380H794L822 850Q824 884 790 884H210Q176 884 178 850Z';
    const w = [96, 70, 120, 84, 110, 62, 128];
    let x = 170,
      g = `<clipPath id="st"><path d="${shape}"/></clipPath><g clip-path="url(#st)">`;
    w.forEach((n, i) => {
      g +=
        panel(`M${x} 370h${n}v530h-${n}Z`, ['deep', 'pale', 'mid', 'black', 'light', 'indigo', 'mid'][i], {
          fade: [x + n / 2, 610, 150],
          shade: false,
        }) +
        stitch(`M${x + n - 7} 370V890`) +
        stitch(`M${x + n + 7} 370V890`);
      x += n;
    });
    g += `<path d="${shape}" fill="url(#shade)"/><path d="${shape}" fill="none" stroke="#07111f" stroke-width="26" opacity=".45" filter="url(#b6)"/></g>`;
    return (
      strap('M346 400C346 90 654 90 654 400', 'deep', 36) +
      g +
      panel('M200 356H800L804 420H196Z', 'deep', { fade: [500, 388, 220] }) +
      stitch('M206 370H794') +
      stitch('M204 406H796') +
      strap('M346 500V390C346 150 654 150 654 390V500', 'indigo', 42) +
      rivet(346, 492) +
      rivet(654, 492) +
      label(452, 372, 96, 40)
    );
  },
  mini: (k = 'mid') =>
    strap('M226 470C250 150 750 150 774 470', k, 40) +
    panel('M200 460H800Q838 700 700 790Q610 838 500 838T300 790Q162 700 200 460Z', k, { fade: [480, 620, 240] }) +
    panel('M190 430H810V520H190Z', k === 'black' ? 'black' : 'indigo', { fade: [500, 475, 240] }) +
    stitch('M198 444H802') +
    stitch('M198 506H802') +
    [270, 480, 690]
      .map(
        (x) =>
          panel(`M${x} 416h34v118h-34Z`, 'deep') + stitch(`M${x + 8} 424V526`, 2.6) + stitch(`M${x + 26} 424V526`, 2.6),
      )
      .join('') +
    stitch('M216 560Q214 690 320 760Q410 812 500 812T680 760Q786 690 784 560') +
    rivet(226, 476) +
    rivet(774, 476) +
    `<circle cx="500" cy="590" r="0"/>` +
    label(552, 640, 96, 56),
  custom: () =>
    bags.tote('indigo').replace(/$/, '') +
    panel('M226 640h150v150h-150Z', 'pale', { fade: [300, 700, 90] }) +
    stitch('M236 650h130v130h-130Z') +
    `<text x="301" y="760" font-family="Besley, Georgia, serif" font-weight="800" font-size="118" text-anchor="middle" fill="#23476a">A</text><text x="301" y="760" font-family="Besley, Georgia, serif" font-weight="800" font-size="118" text-anchor="middle" fill="none" stroke="${THREAD}" stroke-width="3" stroke-dasharray="9 5">A</text>` +
    panel('M636 560L748 580L736 700L622 676Z', 'light', { fade: [690, 630, 80] }) +
    stitch('M646 572L738 588L728 688L632 666Z') +
    `<path d="M690 654c-30-22-38-34-30-46 8-11 24-7 30 5 6-12 22-16 30-5 8 12 0 24-30 46Z" fill="#a8743f" stroke="#f0d3a3" stroke-width="3" stroke-dasharray="6 4"/>`,
};

const list = [
  ['classic-upcycled-denim-tote-bag', bags.tote(), '#e9e2d3', '#d9cfba', '360 470 300 300'],
  ['urban-denim-sling-bag', bags.sling(), '#dfe6ea', '#c6d1d8', '300 400 330 330'],
  ['vintage-patchwork-handbag', bags.patchHandbag(), '#ece4d6', '#dccfb8', '360 440 330 330'],
  ['eco-denim-laptop-bag', bags.laptop(), '#e3e8e0', '#cbd5c8', '560 360 330 330'],
  ['everyday-denim-backpack', bags.backpack(), '#ebe5d9', '#d8cdb9', '360 540 300 300'],
  ['blue-denim-travel-bag', bags.travel(), '#dde5ea', '#c2ced7', '300 480 340 340'],
  ['handmade-denim-crossbody-bag', bags.crossbody(), '#eae1d0', '#d6c8ae', '370 460 320 320'],
  ['recycled-jeans-shopping-bag', bags.shopper(), '#e2e8df', '#c8d3c5', '330 420 320 320'],
  ['denim-cosmetic-pouch', bags.pouch(), '#ece4d6', '#dacdb6', '540 480 300 300'],
  ['premium-patchwork-tote', bags.stripTote(), '#dfe6ea', '#c5d0d8', '320 340 340 340'],
  ['mini-denim-shoulder-bag', bags.mini(), '#ebe5d9', '#d6cab4', '430 400 330 330'],
  ['customized-denim-bag', bags.custom(), '#e4e9e1', '#cad4c7', '210 560 300 300'],
];
const scene = (inner, a, b, box = '0 0 1000 1000', w = 1000, h = 1000) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${defs}<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".78" stop-color="${a}"/><stop offset=".8" stop-color="${b}"/><stop offset="1" stop-color="${b}"/></linearGradient><rect x="-1000" y="-1000" width="4000" height="3000" fill="${a}"/><rect width="1000" height="1000" fill="url(#wall)"/>${inner}</svg>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1.2 });
async function shot(svg, file, w = 1000, h = 1000) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>*{margin:0}body{overflow:hidden}svg{display:block}</style>${svg}`);
  await sharp(await page.screenshot())
    .webp({ quality: 84 })
    .toFile(`frontend/public/demo/${file}.webp`);
}
const only = process.argv[2];
for (const [slug, art, a, b, zoom] of list) {
  if (only && only !== slug) continue;
  await shot(scene(ground() + art, a, b), slug);
  await shot(scene(ground() + art, a, b, zoom), `${slug}-detail`);
}
if (!only || only === 'hero') {
  // Three bags on a workbench beside a stack of folded jeans.
  const fold = (y, k, x = 0) =>
    panel(`M${1130 + x} ${y}h330q34 0 34 34t-34 34h-330q-20 0-20-20v-28q0-20 20-20Z`, k, {
      fade: [1300, y + 30, 140],
    }) +
    stitch(`M${1140 + x} ${y + 12}h318`) +
    `<path d="M${1130 + x} ${y + 35}h330" stroke="#07111f" stroke-width="3" opacity=".4"/>`;
  const jeans = [
    ['pale', 0],
    ['mid', 12],
    ['black', -6],
    ['light', 8],
    ['indigo', -4],
  ]
    .map(([k, x], i) => fold(560 + i * 70, k, x))
    .join('');
  const at = (g, x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${g}</g>`;
  const hero = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200">${defs}<linearGradient id="w2" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#dfe5e6"/><stop offset="1" stop-color="#b9c6cd"/></linearGradient><rect width="1600" height="1200" fill="url(#w2)"/>
<path d="M-100 0L620 0L1500 912H-100Z" fill="#fff" opacity=".28" filter="url(#b14)"/><rect y="908" width="1600" height="300" fill="#a68a64"/><rect y="908" width="1600" height="16" fill="#c6ab84"/>${Array.from({ length: 9 }, (_, i) => `<path d="M0 ${950 + i * 30}C400 ${940 + i * 31} 900 ${966 + i * 29} 1600 ${948 + i * 30}" stroke="#7f6644" stroke-width="2" opacity=".35" fill="none"/>`).join('')}
<ellipse cx="1310" cy="920" rx="230" ry="22" fill="#1b2430" opacity=".55" filter="url(#b30)"/>${jeans}${at(ground(500, 890, 330) + bags.backpack('mid'), -40, 60, 0.96)}${at(ground(500, 850, 330) + bags.mini('light'), 1010, 90, 0.57)}${at(ground(500, 892, 340) + bags.tote('indigo'), 440, 116, 0.93)}</svg>`;
  await shot(hero, 'hero', 1600, 1200);
}
await browser.close();
