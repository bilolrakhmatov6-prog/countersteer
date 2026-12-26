/**
 * Motorcycle catalogue. Names are used descriptively; the 3D models are original procedural designs and the figures are
 * approximate public specifications, rounded for simulation use.
 */
export type Category = 'sport' | 'supersport' | 'superbike' | 'naked' | 'adventure' | 'touring' | 'cruiser' | 'classic' | 'modern' | 'custom' | 'trail' | 'mx' | 'enduro' | 'supermoto' | 'pit' | 'sportquad' | 'racequad' | 'trailquad' | 'utility' | 'youthquad';
export type Layout = 'single' | 'single2t' | 'twin' | 'twin270' | 'vtwin' | 'vtwin45' | 'ltwin' | 'boxer' | 'triple' | 'inline4' | 'cross4' | 'v4' | 'ev';
export const CATEGORY_NAMES: Record<Category, string> = {
  sport: 'Sport', supersport: 'Super sport', superbike: 'Superbike', naked: 'Naked', adventure: 'Adventure', touring: 'Touring', cruiser: 'Cruiser',
  classic: 'Classic', modern: 'Modern', custom: 'Custom', trail: 'Dirt', mx: 'Motocross', enduro: 'Enduro', supermoto: 'Supermoto', pit: 'Pit bike',
  sportquad: 'Sport quad', racequad: 'Racing quad', trailquad: 'Off-road quad', utility: 'Utility ATV', youthquad: 'Youth quad',
};
export interface Bike {
  id: string; brand: string; model: string; year: number; cat: Category; layout: Layout; cc: number; hp: number; hpRpm: number; tq: number; tqRpm: number;
  redline: number; kg: number; wb: number; seat: number; gears: number; top: number; price: number; c1: string; c2: string;
  /** Four-wheelers only: drivetrain, track widths and tire radii in metres. */
  quad?: { drive: 'chain' | 'shaft' | 'awd'; trackF: number; trackR: number; rF: number; rR: number; w: number; irs: boolean; cvt: boolean; style: number };
}
export type Vehicle = 'moto' | 'dirt' | 'atv';
export const isQuad = (c: Category) => c === 'sportquad' || c === 'racequad' || c === 'trailquad' || c === 'utility' || c === 'youthquad';
export const isDirt = (c: Category) => c === 'mx' || c === 'enduro' || c === 'pit' || c === 'trail' || isQuad(c);
export const isRoad = (c: Category) => ['superbike', 'supersport', 'sport', 'touring', 'cruiser', 'custom', 'classic'].includes(c);
export const isOffroad = (c: Category) => isDirt(c) || c === 'adventure';

type Row = [string, string, number, Category, Layout, number, number, number, number, number, number, number, number, number, number, number, number, string, string];
//  brand, model, year, category, layout, cc, hp, @rpm, Nm, @rpm, redline, wet kg, wheelbase mm, seat mm, gears, top km/h, price, colours
const R: Row[] = [
  ['Kawasaki', 'KX250', 2024, 'mx', 'single', 249, 43, 13000, 28, 9500, 14200, 108, 1485, 950, 5, 125, 9000, '#3fae2a', '#111214'],
  ['Kawasaki', 'KX450', 2024, 'mx', 'single', 449, 57, 9600, 51, 7300, 11500, 113, 1480, 960, 5, 145, 10400, '#3fae2a', '#f2f2f0'],
  ['Kawasaki', 'KX500', 1998, 'mx', 'single2t', 499, 60, 6500, 68, 6000, 7600, 109, 1510, 950, 5, 150, 9800, '#3fae2a', '#5b2a86'],
  ['Kawasaki', 'KLX110R', 2023, 'pit', 'single', 112, 7.3, 8000, 8, 4000, 9000, 76, 1075, 680, 4, 72, 2600, '#3fae2a', '#1a1a1a'],
  ['Kawasaki', 'KLX300SM', 2023, 'supermoto', 'single', 292, 29, 8500, 25, 6800, 10500, 138, 1435, 860, 6, 140, 6600, '#2b2d30', '#3fae2a'],
  ['Kawasaki', 'Ninja 400', 2022, 'sport', 'twin', 399, 45, 10000, 37, 8000, 12000, 168, 1370, 785, 6, 190, 5500, '#3fae2a', '#15171a'],
  ['Kawasaki', 'Ninja ZX-6R', 2024, 'supersport', 'inline4', 636, 122, 13000, 69, 10800, 15500, 198, 1400, 830, 6, 262, 11400, '#3fae2a', '#15171a'],
  ['Kawasaki', 'Ninja ZX-10R', 2024, 'superbike', 'inline4', 998, 203, 13200, 115, 11400, 14700, 207, 1450, 835, 6, 299, 17800, '#3fae2a', '#15171a'],
  ['Kawasaki', 'Ninja H2', 2021, 'superbike', 'inline4', 998, 228, 11500, 142, 11000, 14000, 238, 1455, 825, 6, 335, 30500, '#23262a', '#3fae2a'],
  ['Kawasaki', 'Z900', 2024, 'naked', 'inline4', 948, 124, 9500, 98, 7700, 11500, 212, 1450, 800, 6, 240, 9700, '#2a2d31', '#3fae2a'],
  ['Kawasaki', 'Z1 900', 1973, 'classic', 'inline4', 903, 82, 8500, 73, 7000, 9500, 246, 1490, 815, 5, 212, 18500, '#6b2a12', '#d47a1c'],
  ['Honda', 'CRF250R', 2024, 'mx', 'single', 249, 42, 12500, 28, 9200, 14000, 104, 1477, 961, 5, 124, 8900, '#d81e21', '#f2f2f0'],
  ['Honda', 'CRF450R', 2024, 'mx', 'single', 450, 56, 9500, 50, 7000, 11300, 113, 1481, 965, 5, 145, 10300, '#d81e21', '#f2f2f0'],
  ['Honda', 'CR500R', 2001, 'mx', 'single2t', 491, 61, 6200, 72, 5800, 7400, 107, 1490, 945, 5, 152, 9900, '#d81e21', '#f2f2f0'],
  ['Honda', 'CRF110F', 2024, 'pit', 'single', 109, 7.3, 7500, 8, 5500, 8800, 77, 1065, 667, 4, 70, 2600, '#d81e21', '#f2f2f0'],
  ['Honda', 'CRF300L', 2024, 'trail', 'single', 286, 27, 8500, 27, 6500, 10000, 142, 1445, 880, 6, 132, 5700, '#d81e21', '#f2f2f0'],
  ['Honda', 'CBR600RR', 2024, 'supersport', 'inline4', 599, 119, 14000, 63, 11500, 15500, 193, 1370, 820, 6, 257, 12100, '#d81e21', '#1c2a52'],
  ['Honda', 'CBR1000RR-R Fireblade SP', 2024, 'superbike', 'inline4', 1000, 215, 14000, 113, 12000, 15000, 201, 1455, 830, 6, 299, 28900, '#d81e21', '#1c2a52'],
  ['Honda', 'CB750 Four', 1969, 'classic', 'inline4', 736, 67, 8000, 59, 7000, 8800, 235, 1455, 800, 5, 200, 16500, '#14506b', '#c9a24b'],
  ['Honda', 'Africa Twin 1100', 2024, 'adventure', 'twin270', 1084, 101, 7500, 112, 5500, 8500, 231, 1575, 850, 6, 205, 14800, '#d81e21', '#f2f2f0'],
  ['Honda', 'Gold Wing', 2024, 'touring', 'boxer', 1833, 125, 5500, 170, 4500, 6200, 367, 1695, 745, 7, 185, 24700, '#7a1016', '#1b1b1d'],
  ['Honda', 'CB1000R', 2023, 'modern', 'inline4', 998, 143, 10500, 104, 8250, 11500, 212, 1455, 830, 6, 230, 13000, '#1f2124', '#a8abb0'],
  ['Yamaha', 'YZ125', 2024, 'mx', 'single2t', 125, 35, 11500, 22, 10500, 12800, 95, 1440, 975, 6, 118, 7000, '#0b3fa8', '#f2f2f0'],
  ['Yamaha', 'YZ250F', 2024, 'mx', 'single', 250, 42, 12500, 28, 9500, 14000, 106, 1475, 970, 5, 124, 8900, '#0b3fa8', '#101114'],
  ['Yamaha', 'YZ450F', 2024, 'mx', 'single', 450, 58, 9800, 51, 7400, 11600, 109, 1480, 965, 5, 146, 10100, '#0b3fa8', '#f2f2f0'],
  ['Yamaha', 'WR450F', 2024, 'enduro', 'single', 449, 50, 9000, 48, 6800, 10800, 119, 1465, 955, 5, 150, 10400, '#0b3fa8', '#101114'],
  ['Yamaha', 'YZF-R7', 2023, 'sport', 'twin270', 689, 73, 8750, 67, 6500, 10200, 188, 1395, 835, 6, 225, 9200, '#0b3fa8', '#101114'],
  ['Yamaha', 'YZF-R6', 2017, 'supersport', 'inline4', 599, 117, 14500, 62, 10500, 16500, 190, 1375, 850, 6, 262, 12200, '#0b3fa8', '#101114'],
  ['Yamaha', 'YZF-R1', 2024, 'superbike', 'cross4', 998, 198, 13500, 113, 11500, 14500, 201, 1405, 855, 6, 299, 18400, '#0b3fa8', '#101114'],
  ['Yamaha', 'MT-07', 2024, 'naked', 'twin270', 689, 73, 8750, 67, 6500, 10200, 184, 1400, 805, 6, 210, 8200, '#2a2e35', '#2fb3d6'],
  ['Yamaha', 'MT-09 SP', 2024, 'naked', 'triple', 890, 117, 10000, 93, 7000, 11500, 194, 1430, 825, 6, 225, 12300, '#20242a', '#0b3fa8'],
  ['Yamaha', 'Ténéré 700', 2024, 'adventure', 'twin270', 689, 72, 9000, 68, 6500, 10000, 205, 1595, 875, 6, 190, 10800, '#0b3fa8', '#e8e6df'],
  ['Yamaha', 'RD350', 1973, 'classic', 'twin', 347, 39, 7500, 37, 7000, 8700, 155, 1320, 790, 6, 165, 8800, '#d14a1b', '#f0ede2'],
  ['Suzuki', 'RM-Z450', 2024, 'mx', 'single', 449, 55, 9500, 49, 7200, 11300, 112, 1480, 960, 5, 143, 9000, '#f4d200', '#1f4fa3'],
  ['Suzuki', 'RM250', 2008, 'mx', 'single2t', 249, 48, 8500, 43, 7600, 9400, 102, 1470, 950, 5, 136, 7200, '#f4d200', '#1f4fa3'],
  ['Suzuki', 'DR-Z400SM', 2023, 'supermoto', 'single', 398, 39, 7600, 39, 6600, 9800, 146, 1460, 890, 5, 150, 7500, '#1f4fa3', '#f2f2f0'],
  ['Suzuki', 'GSX-R750', 2024, 'supersport', 'inline4', 750, 148, 13200, 86, 11200, 15000, 190, 1390, 810, 6, 280, 12900, '#1f4fa3', '#f2f2f0'],
  ['Suzuki', 'GSX-R1000R', 2024, 'superbike', 'inline4', 999, 199, 13200, 118, 10800, 14500, 203, 1420, 825, 6, 299, 18600, '#1f4fa3', '#f2f2f0'],
  ['Suzuki', 'Hayabusa', 2024, 'sport', 'inline4', 1340, 188, 9700, 150, 7000, 11000, 264, 1480, 800, 6, 299, 19400, '#1b1c1f', '#c1862f'],
  ['Suzuki', 'V-Strom 1050DE', 2024, 'adventure', 'vtwin', 1037, 106, 8500, 100, 6000, 9500, 252, 1595, 880, 6, 205, 15900, '#f4d200', '#1b1c1f'],
  ['KTM', '125 SX', 2024, 'mx', 'single2t', 125, 39, 11300, 25, 9300, 12500, 92, 1486, 960, 6, 120, 7500, '#f26a10', '#f2f2f0'],
  ['KTM', '450 SX-F', 2024, 'mx', 'single', 450, 63, 9500, 53, 7300, 11500, 107, 1493, 958, 5, 148, 11200, '#f26a10', '#12141a'],
  ['KTM', '300 EXC Hardenduro', 2024, 'enduro', 'single2t', 293, 54, 8500, 52, 7000, 9600, 111, 1489, 963, 6, 135, 12500, '#f26a10', '#5b2f8f'],
  ['KTM', '500 EXC-F', 2024, 'enduro', 'single', 511, 55, 8500, 53, 6800, 10200, 114, 1489, 963, 6, 160, 12800, '#f26a10', '#12141a'],
  ['KTM', '450 SMR', 2024, 'supermoto', 'single', 450, 63, 9500, 53, 7300, 11500, 109, 1455, 890, 5, 155, 11900, '#f26a10', '#12141a'],
  ['KTM', '1390 Super Duke R', 2024, 'naked', 'vtwin', 1350, 190, 10000, 145, 8000, 11000, 212, 1491, 834, 6, 270, 21500, '#f26a10', '#12141a'],
  ['KTM', '1290 Super Adventure R', 2024, 'adventure', 'vtwin', 1301, 160, 9000, 138, 6500, 10000, 245, 1577, 880, 6, 240, 20600, '#f26a10', '#f2f2f0'],
  ['Ducati', 'Panigale V4 S', 2024, 'superbike', 'v4', 1103, 215, 13000, 123, 9500, 14500, 198, 1469, 850, 6, 299, 31500, '#c8102e', '#1a1a1c'],
  ['Ducati', 'Panigale V2', 2023, 'supersport', 'ltwin', 955, 155, 10750, 104, 9000, 11800, 200, 1436, 840, 6, 265, 18500, '#c8102e', '#f2f2f0'],
  ['Ducati', 'Monster', 2024, 'naked', 'ltwin', 937, 111, 9250, 93, 6500, 10200, 188, 1474, 820, 6, 225, 12000, '#c8102e', '#1a1a1c'],
  ['Ducati', 'Hypermotard 698 Mono', 2024, 'supermoto', 'single', 659, 77, 9750, 63, 8000, 10250, 151, 1443, 904, 6, 200, 13500, '#c8102e', '#f2f2f0'],
  ['Ducati', '916', 1994, 'classic', 'ltwin', 916, 109, 9000, 90, 7000, 10500, 204, 1410, 790, 6, 260, 24000, '#c8102e', '#c8102e'],
  ['BMW Motorrad', 'S 1000 RR', 2024, 'superbike', 'inline4', 999, 207, 13750, 113, 11000, 14600, 197, 1457, 832, 6, 299, 19300, '#eceff1', '#1b4f9c'],
  ['BMW Motorrad', 'R 1300 GS', 2024, 'adventure', 'boxer', 1300, 145, 7750, 149, 6500, 9000, 237, 1518, 850, 6, 225, 20500, '#eceff1', '#1b4f9c'],
  ['BMW Motorrad', 'K 1600 GT', 2024, 'touring', 'inline4', 1649, 160, 6750, 180, 5250, 8500, 343, 1618, 810, 6, 240, 25000, '#26354a', '#b9bec4'],
  ['BMW Motorrad', 'R 80 G/S', 1980, 'classic', 'boxer', 798, 50, 6500, 57, 5000, 7300, 186, 1447, 860, 5, 168, 14500, '#eceff1', '#1b4f9c'],
  ['BMW Motorrad', 'R nineT', 2023, 'modern', 'boxer', 1170, 109, 7250, 116, 6000, 8500, 221, 1497, 805, 6, 215, 16000, '#202225', '#b08d57'],
  ['Aprilia', 'RSV4 Factory', 2024, 'superbike', 'v4', 1099, 217, 13000, 125, 10500, 14200, 202, 1436, 845, 6, 305, 26500, '#17181a', '#d0131e'],
  ['Aprilia', 'RS 660', 2024, 'sport', 'twin270', 659, 100, 10500, 67, 8500, 11500, 183, 1370, 820, 6, 233, 11700, '#d0131e', '#17181a'],
  ['Aprilia', 'Tuareg 660', 2024, 'adventure', 'twin270', 659, 80, 9250, 70, 6500, 10200, 204, 1525, 860, 6, 200, 12100, '#ece8dc', '#d0131e'],
  ['Triumph', 'Street Triple 765 RS', 2024, 'naked', 'triple', 765, 128, 12000, 80, 9500, 12650, 188, 1399, 836, 6, 240, 13000, '#8d9298', '#d3b100'],
  ['Triumph', 'Tiger 900 Rally Pro', 2024, 'adventure', 'triple', 888, 107, 9500, 90, 6850, 10200, 228, 1551, 870, 6, 200, 17000, '#c9bfa6', '#1f2022'],
  ['Triumph', 'Bonneville T120', 1967, 'classic', 'twin', 649, 46, 6500, 52, 5500, 7200, 178, 1400, 775, 4, 175, 15000, '#174a7a', '#d8d6cf'],
  ['Triumph', 'Speed Twin 1200', 2024, 'modern', 'twin270', 1200, 104, 7750, 112, 4250, 8000, 216, 1413, 805, 6, 215, 13600, '#6e1218', '#b9bcc0'],
  ['Triumph', 'TF 250-X', 2024, 'mx', 'single', 250, 47, 13500, 28, 9500, 14400, 104, 1487, 960, 5, 126, 10000, '#f1d500', '#111315'],
  ['Harley-Davidson', 'Fat Boy 114', 2024, 'cruiser', 'vtwin45', 1868, 94, 5020, 155, 3000, 5700, 317, 1665, 675, 6, 180, 22000, '#1a1a1c', '#a9adb2'],
  ['Harley-Davidson', 'Sportster S', 2024, 'cruiser', 'vtwin', 1252, 121, 7500, 127, 6000, 9500, 228, 1520, 765, 6, 220, 16500, '#5a1a12', '#1a1a1c'],
  ['Harley-Davidson', 'Road Glide', 2024, 'touring', 'vtwin45', 1923, 107, 5020, 175, 3500, 5700, 380, 1625, 715, 6, 185, 28000, '#2f3b4d', '#a9adb2'],
  ['Harley-Davidson', 'Panhead Bobber', 1955, 'custom', 'vtwin45', 1200, 60, 4800, 98, 2800, 5200, 248, 1560, 660, 4, 160, 26500, '#3a0d10', '#c7a262'],
  ['Husqvarna', 'FC 450', 2024, 'mx', 'single', 450, 63, 9500, 53, 7300, 11500, 108, 1493, 958, 5, 148, 11300, '#f0f0ee', '#1d3557'],
  ['Husqvarna', 'TE 300', 2024, 'enduro', 'single2t', 293, 54, 8500, 52, 7000, 9600, 112, 1487, 963, 6, 135, 12400, '#f0f0ee', '#1d3557'],
  ['Husqvarna', '701 Supermoto', 2023, 'supermoto', 'single', 693, 74, 8000, 73, 6750, 9200, 158, 1474, 890, 6, 190, 12600, '#f0f0ee', '#1d3557'],
  ['Husqvarna', 'Vitpilen 801', 2024, 'modern', 'twin270', 799, 105, 9250, 87, 8000, 10200, 180, 1388, 820, 6, 220, 11000, '#d9d9d5', '#e3f000'],
  ['GasGas', 'MC 250F', 2024, 'mx', 'single', 250, 46, 13500, 27, 10000, 14300, 103, 1493, 958, 5, 126, 9400, '#cf0a1c', '#f2f2f0'],
  ['GasGas', 'EC 300', 2024, 'enduro', 'single2t', 293, 54, 8500, 52, 7000, 9600, 112, 1489, 963, 6, 135, 11300, '#cf0a1c', '#f2f2f0'],
  ['GasGas', 'SM 700', 2024, 'supermoto', 'single', 693, 74, 8000, 73, 6750, 9200, 158, 1476, 898, 6, 190, 11300, '#cf0a1c', '#101114'],
  ['Beta', 'RR 300 Racing', 2024, 'enduro', 'single2t', 293, 53, 8300, 51, 7000, 9500, 110, 1477, 930, 6, 132, 10900, '#c9151e', '#1c3f94'],
  ['Beta', 'RR 390', 2024, 'enduro', 'single', 386, 45, 9200, 40, 7200, 10800, 113, 1482, 930, 6, 140, 11000, '#c9151e', '#f2f2f0'],
  ['Sherco', '300 SE Factory', 2024, 'enduro', 'single2t', 293, 53, 8400, 51, 7000, 9500, 109, 1465, 950, 6, 134, 11900, '#0f3f9e', '#f4d200'],
  ['Sherco', '450 SEF Factory', 2024, 'enduro', 'single', 449, 51, 9000, 48, 7000, 10800, 113, 1480, 950, 6, 145, 12200, '#0f3f9e', '#f4d200'],
  ['Pitster Pro', 'LXR 155', 2022, 'pit', 'single', 155, 15, 9000, 13.5, 7000, 10500, 72, 1210, 840, 4, 95, 2900, '#17181a', '#33a1c9'],
  ['Fantic', 'XX 250', 2024, 'mx', 'single2t', 249, 49, 8700, 44, 7600, 9500, 100, 1465, 965, 5, 138, 8600, '#1c2b6b', '#d81e21'],
  ['TM Racing', 'SMX 450', 2024, 'supermoto', 'single', 449, 60, 9500, 52, 7400, 11500, 108, 1460, 900, 5, 158, 13500, '#1557b0', '#f2f2f0'],
  ['Stark Future', 'Varg MX', 2024, 'mx', 'ev', 0, 80, 11000, 80, 3000, 14200, 118, 1480, 970, 1, 140, 13200, '#c8c9c4', '#d6321f'],
  ['Zero', 'SR/F', 2024, 'modern', 'ev', 0, 110, 5600, 190, 1000, 7500, 220, 1450, 787, 1, 200, 20500, '#3c4a3e', '#1a1b1c'],
  ['Royal Enfield', 'Himalayan 450', 2024, 'adventure', 'single', 452, 40, 8000, 40, 5500, 9000, 196, 1510, 825, 6, 150, 5800, '#4c5a52', '#e3dfd3'],
  ['Royal Enfield', 'Continental GT 650', 2024, 'classic', 'twin270', 648, 47, 7250, 52, 5250, 7800, 211, 1398, 820, 6, 170, 6400, '#c6c9cc', '#1a3a68'],
  ['Indian', 'Scout Bobber', 2024, 'cruiser', 'vtwin', 1133, 100, 8000, 97, 6000, 9000, 246, 1562, 649, 6, 195, 13500, '#2b1713', '#8c8f93'],
  ['Moto Guzzi', 'V7 Special', 2024, 'classic', 'vtwin', 853, 65, 6800, 73, 5000, 7500, 223, 1450, 780, 6, 175, 9500, '#1f4e8c', '#d9dbdd'],
  ['MV Agusta', 'F3 800 RR', 2024, 'supersport', 'triple', 798, 147, 13000, 88, 10100, 13800, 190, 1380, 830, 6, 270, 25500, '#b80f1f', '#c9cccf'],
  ['Countersteer Works', 'Café 900', 2024, 'custom', 'inline4', 903, 96, 9000, 84, 7200, 10200, 196, 1440, 790, 5, 220, 19000, '#d8d2c2', '#7a1f14'],
  ['Countersteer Works', 'Longfork Chopper', 2024, 'custom', 'vtwin45', 1600, 82, 5000, 135, 3000, 5600, 268, 1860, 640, 5, 175, 27500, '#123c4a', '#d8a23a'],
  ['Countersteer Works', 'Street Tracker 700', 2024, 'custom', 'twin270', 689, 78, 9000, 68, 6500, 10200, 172, 1430, 830, 6, 205, 14500, '#efeadc', '#b8401c'],
];
// ATVs: ...the same columns, then drive, front/rear track mm, front/rear tire diameter in inches, tire width mm, independent rear, CVT, body style
type QRow = [...Row, 'chain' | 'shaft' | 'awd', number, number, number, number, number, boolean, boolean, number];
const Q: QRow[] = [
  ['Yamaha', 'Raptor 700R', 2024, 'sportquad', 'single', 686, 47, 6500, 60, 5000, 8500, 191, 1280, 780, 5, 125, 9900, '#0b3fa8', '#f2f2f0', 'chain', 950, 930, 21, 20, 240, false, false, 0],
  ['Yamaha', 'Banshee 350', 2006, 'sportquad', 'single2t', 347, 38, 8500, 34, 7200, 9600, 182, 1280, 800, 6, 118, 7200, '#f2f2f0', '#0b3fa8', 'chain', 880, 860, 21, 20, 230, false, false, 1],
  ['Suzuki', 'LT-Z400 QuadSport', 2014, 'sportquad', 'single', 398, 38, 8000, 36, 6500, 9500, 185, 1245, 810, 5, 118, 6900, '#1f4fa3', '#f4d200', 'chain', 925, 900, 21, 20, 230, false, false, 2],
  ['Honda', 'TRX250X', 2024, 'sportquad', 'single', 229, 19, 7000, 20, 5500, 8500, 172, 1123, 797, 5, 92, 5200, '#d81e21', '#f2f2f0', 'shaft', 810, 790, 22, 20, 220, false, false, 1],
  ['Honda', 'FourTrax 250R', 1989, 'sportquad', 'single2t', 246, 36, 8000, 33, 7300, 9200, 147, 1230, 760, 6, 115, 8800, '#f2f2f0', '#d81e21', 'chain', 850, 830, 21, 20, 220, false, false, 1],
  ['Polaris', 'Predator 500', 2006, 'sportquad', 'single', 499, 42, 7600, 44, 6000, 9000, 200, 1283, 810, 5, 120, 6400, '#c8102e', '#1a1a1c', 'chain', 920, 900, 21, 20, 230, false, false, 2],
  ['Yamaha', 'YFZ450R', 2024, 'racequad', 'single', 449, 45, 9500, 42, 7500, 11200, 184, 1270, 795, 5, 130, 10200, '#0b3fa8', '#101114', 'chain', 1040, 980, 21, 18, 240, false, false, 3],
  ['Honda', 'TRX450R', 2014, 'racequad', 'single', 449, 44, 9000, 42, 7000, 10800, 174, 1275, 830, 5, 128, 8900, '#d81e21', '#f2f2f0', 'chain', 1010, 970, 22, 20, 230, false, false, 2],
  ['Suzuki', 'LT-R450 QuadRacer', 2009, 'racequad', 'single', 450, 45, 9500, 43, 7600, 11000, 178, 1273, 780, 5, 130, 8700, '#f4d200', '#1f4fa3', 'chain', 1060, 1000, 20, 18, 240, false, false, 3],
  ['Kawasaki', 'KFX450R', 2014, 'racequad', 'single', 449, 45, 9400, 42, 7400, 11000, 180, 1275, 800, 5, 129, 8600, '#3fae2a', '#111214', 'chain', 1010, 980, 21, 18, 240, false, false, 0],
  ['KTM', '450 SX ATV', 2010, 'racequad', 'single', 449, 48, 9500, 45, 7500, 11300, 166, 1270, 805, 5, 134, 11500, '#f26a10', '#12141a', 'chain', 1070, 1000, 20, 18, 240, false, false, 3],
  ['Can-Am', 'DS 450 X mx', 2014, 'racequad', 'single', 449, 46, 9500, 43, 7600, 11200, 169, 1270, 790, 5, 131, 9900, '#f4c400', '#1a1a1c', 'chain', 1070, 1000, 20, 18, 240, false, false, 3],
  ['Can-Am', 'Renegade X mr 1000R', 2024, 'trailquad', 'vtwin', 976, 91, 7500, 91, 5500, 8200, 372, 1410, 877, 1, 132, 17300, '#f4c400', '#1a1a1c', 'awd', 990, 970, 27, 27, 280, true, true, 4],
  ['Polaris', 'Scrambler XP 1000 S', 2024, 'trailquad', 'twin', 952, 89, 7300, 88, 5500, 8200, 396, 1448, 930, 1, 130, 16000, '#c8102e', '#1a1a1c', 'awd', 1160, 1150, 27, 27, 280, true, true, 4],
  ['Yamaha', 'Grizzly 700 EPS', 2024, 'utility', 'single', 686, 46, 6200, 58, 5200, 7800, 314, 1250, 860, 1, 108, 11300, '#4f5b3a', '#1b1c1f', 'awd', 940, 920, 26, 26, 260, true, true, 5],
  ['Honda', 'FourTrax Rubicon 520', 2024, 'utility', 'single', 518, 36, 6000, 46, 4800, 7000, 320, 1295, 870, 5, 96, 9900, '#9b1a1c', '#1b1c1f', 'awd', 925, 915, 25, 25, 250, true, false, 5],
  ['Suzuki', 'KingQuad 750AXi', 2024, 'utility', 'single', 722, 48, 6500, 59, 5000, 7900, 306, 1285, 920, 1, 106, 10800, '#5a3a20', '#1b1c1f', 'awd', 930, 915, 25, 25, 260, true, true, 6],
  ['Kawasaki', 'Brute Force 750', 2024, 'utility', 'vtwin', 749, 50, 6750, 58, 4750, 8000, 319, 1283, 914, 1, 112, 11000, '#2d5d2a', '#1b1c1f', 'awd', 930, 915, 25, 25, 260, true, true, 6],
  ['Polaris', 'Sportsman 570', 2024, 'utility', 'single', 567, 44, 7000, 48, 5000, 8000, 326, 1283, 858, 1, 105, 8000, '#3a4a5c', '#1b1c1f', 'awd', 1020, 1010, 25, 25, 260, true, true, 6],
  ['CFMOTO', 'CFORCE 600', 2024, 'utility', 'single', 580, 41, 6800, 48, 5500, 7800, 353, 1301, 890, 1, 100, 7400, '#1f6e8c', '#1b1c1f', 'awd', 985, 965, 25, 25, 260, true, true, 5],
  ['Yamaha', 'Raptor 110', 2024, 'youthquad', 'single', 112, 7.5, 7500, 8, 5500, 8800, 109, 1000, 640, 1, 55, 3300, '#0b3fa8', '#f2f2f0', 'chain', 710, 690, 18, 17, 180, false, true, 1],
  ['Honda', 'TRX90X', 2024, 'youthquad', 'single', 86, 6.5, 7000, 7, 5000, 8300, 118, 990, 630, 4, 52, 3400, '#d81e21', '#f2f2f0', 'chain', 680, 660, 19, 18, 180, false, false, 1],
  ['Kawasaki', 'KFX90', 2024, 'youthquad', 'single', 89, 7, 7500, 7, 5500, 8800, 122, 980, 650, 1, 54, 3100, '#3fae2a', '#1a1a1a', 'chain', 690, 670, 19, 18, 180, false, true, 0],
  ['Can-Am', 'DS 70', 2024, 'youthquad', 'single', 70, 5, 7000, 5.5, 5000, 8200, 117, 930, 600, 1, 42, 2900, '#f4c400', '#1a1a1c', 'chain', 680, 660, 17, 16, 170, false, true, 2],
];
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const BIKES: Bike[] = R.map(([brand, model, year, cat, layout, cc, hp, hpRpm, tq, tqRpm, redline, kg, wb, seat, gears, top, price, c1, c2]) =>
  ({ id: slug(`${brand}-${model}`), brand, model, year, cat, layout, cc, hp, hpRpm, tq, tqRpm, redline, kg, wb: wb / 1000, seat: seat / 1000, gears, top, price, c1, c2 }));
for (const r of Q) { const [brand, model, year, cat, layout, cc, hp, hpRpm, tq, tqRpm, redline, kg, wb, seat, gears, top, price, c1, c2, drive, tf, tr, df, dr, w, irs, cvt, style] = r; BIKES.push({ id: slug(`${brand}-${model}`), brand, model, year, cat, layout, cc, hp, hpRpm, tq, tqRpm, redline, kg, wb: wb / 1000, seat: seat / 1000, gears, top, price, c1, c2, quad: { drive, trackF: tf / 1000, trackR: tr / 1000, rF: df * 0.0127, rR: dr * 0.0127, w: w / 1000, irs, cvt, style } }); }
/** Which control layout a vehicle uses. */
/** How the engine is started. Taken from the real machines: older two-strokes and classics are kick only, some small and vintage bikes have both. */
export type Starter = 'kick' | 'electric' | 'both' | 'none';
const KICK = new Set(['kawasaki-kx500', 'honda-cr500r', 'yamaha-yz125', 'suzuki-rm250', 'ktm-125-sx', 'fantic-xx-250', 'suzuki-rm-z450', 'yamaha-rd350', 'triumph-bonneville-t120', 'harley-davidson-panhead-bobber', 'pitster-pro-lxr-155', 'yamaha-banshee-350', 'honda-fourtrax-250r']), BOTH = new Set(['kawasaki-klx110r', 'honda-crf110f', 'kawasaki-z1-900', 'honda-cb750-four', 'bmw-motorrad-r-80-g-s', 'beta-rr-300-racing']);
export const starterOf = (b: Bike): Starter => (b.layout === 'ev' ? 'none' : KICK.has(b.id) ? 'kick' : BOTH.has(b.id) ? 'both' : 'electric');
export const vehicleOf = (b: Bike): Vehicle => (b.quad ? 'atv' : isDirt(b.cat) || b.cat === 'supermoto' ? 'dirt' : 'moto');
export const BIKE_BY_ID = new Map(BIKES.map((b) => [b.id, b]));
export const bikeById = (id: string): Bike => BIKE_BY_ID.get(id) ?? BIKES[1];
export const BRANDS = [...new Set(BIKES.map((b) => b.brand))];
export const STARTER_BIKES = ['kawasaki-kx250', 'yamaha-mt-07'];
