const colors = require('tailwindcss/colors');

const dark = {
  gray1: colors.black,
  gray2: colors.zinc[950],
  gray3: colors.zinc[900],
  gray4: colors.zinc[800],
  gray5: colors.zinc[700],
  gray6: colors.zinc[600],
  // Muted text, placeholders and idle tab icons. Between zinc-500 and zinc-400:
  // zinc-500 read too faded on dark surfaces (3.7:1 on gray3), this is ~5.2:1
  // while staying a step below gray8 so the hierarchy holds.
  gray7: '#8a8a93',
  gray8: colors.zinc[400],
  gray9: colors.zinc[400],
  gray10: colors.zinc[300],
  gray11: colors.zinc[200],
  gray12: colors.zinc[100],
  gray13: colors.white,
  blue1: colors.blue[300],
  blue2: colors.blue[400],
  green1: colors.emerald[300],
  green2: colors.emerald[300],
  amber1: colors.amber[300],
  amber2: colors.amber[300],
  amber3: colors.amber[400],
  red1: colors.red[400],
  purple1: colors.violet[300],
  pink1: colors.rose[400],
};

const light = {
  gray1: colors.white,
  gray2: colors.white,
  // Between zinc-100 and zinc-200: lighter surface that still reads as gray on white.
  gray3: '#ececef',
  gray4: colors.zinc[300],
  gray5: colors.zinc[400],
  gray6: colors.zinc[500],
  gray7: colors.zinc[500],
  gray8: colors.zinc[500],
  gray9: colors.zinc[600],
  gray10: colors.zinc[700],
  gray11: colors.zinc[800],
  gray12: colors.zinc[900],
  gray13: colors.zinc[950],
  blue1: colors.blue[500],
  blue2: colors.blue[600],
  green1: colors.emerald[500],
  green2: colors.emerald[700],
  amber1: colors.amber[500],
  amber2: colors.amber[700],
  amber3: colors.amber[700],
  red1: colors.red[600],
  purple1: colors.violet[600],
  pink1: colors.rose[700],
};

module.exports = { palettes: { dark, light } };
