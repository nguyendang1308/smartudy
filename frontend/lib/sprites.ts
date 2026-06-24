// Pixel-art character sprite data (ported verbatim from the design source of truth).
// Each sprite is a palette (single-char key -> color) + a row map. The PixelSprite
// component walks the map and emits one <rect> per non-"." cell.

// Shared skin / eye / white tones reused across palettes.
const SK = "#F6CDA8";
const SS = "#E6AE83";
const EY = "#241C33";
const WH = "#fff";

export type SpriteName = "luna" | "kai" | "anna" | "park" | "grace";

export interface SpriteDef {
  pal: Record<string, string>;
  map: string[];
}

export const PIX: Record<SpriteName, SpriteDef> = {
  luna: {
    pal: { H: "#3A2480", h: "#8C6FEA", M: "#FFD75E", S: SK, s: SS, E: EY, P: "#C0683E", B: "#FF9F80", T: "#6F4FE3", t: "#5A3BD0" },
    map: [
      "....HHHHHHHH....",
      "..MHhhhhhhhhHH..",
      ".MMhhhhhhhhhhHH.",
      "..hSSSSSSSSSSh..",
      "..hSSSSSSSSSSh..",
      "..hSSEESSEESSh..",
      "..hSSSSSSSSSSh..",
      "..hSBSSPPSSBSh..",
      "..hSSSSPPSSSSh..",
      "...sSSSSSSSSs...",
      ".....sSSSSs.....",
      "...TTTTTTTTTT...",
      "..TTTtTTTTtTTT..",
      ".TTTTTTTTTTTTTT.",
      ".TTTTTTTTTTTTTT.",
      "..TTTTTTTTTTTT..",
    ],
  },
  kai: {
    pal: { H: "#1E5C9E", h: "#3AA0E0", S: "#E7B68C", s: "#CE9870", E: EY, W: WH, T: "#FF6238", t: "#C53914" },
    map: [
      "...HHHHHHHHHH...",
      "..HhhhhhhhhhhH..",
      "..HhhhhhhhhhhH..",
      "..hSSSSSSSSSSh..",
      "..SSSSSSSSSSSS..",
      "..SSEESSSSEESS..",
      "..SSSSSSSSSSSS..",
      "..SSSWWWWWWSSS..",
      "..SSSSWWWWSSSS..",
      "...SSSSSSSSSS...",
      ".....sSSSSs.....",
      "...TTTTTTTTTT...",
      "..TTTtTTTTtTTT..",
      ".TTTTTTTTTTTTTT.",
      ".TTTTTTTTTTTTTT.",
      "..TTTTTTTTTTTT..",
    ],
  },
  anna: {
    pal: { H: "#4A2E1E", h: "#6E4329", S: "#F2C6A0", s: "#DDA478", E: EY, P: "#B5663C", T: "#6F4FE3", t: "#5A3BD0" },
    map: [
      "......HH........",
      "....HHHHHHHH....",
      "..HhhhhhhhhhhH..",
      "..HhhhhhhhhhhH..",
      "..hSSSSSSSSSSh..",
      "..hSSEESSEESSh..",
      "..hSSSSSSSSSSh..",
      "..hSSSPPPPSSSh..",
      "...sSSSSSSSSs...",
      ".....sSSSSs.....",
      "...TTTTTTTTTT...",
      "..TTTtTTTTtTTT..",
      ".TTTTTTTTTTTTTT.",
      ".TTTTTTTTTTTTTT.",
      "..TTTTTTTTTTTT..",
      "...TTTTTTTTTT...",
    ],
  },
  park: {
    pal: { h: "#C9C3D6", S: "#E6B58E", s: "#CE9870", E: EY, P: "#B7B2C0", Q: "#9A8E7A", T: "#494339", t: "#312D27" },
    map: [
      "....hhSSSShh....",
      "..hhhSSSSSShhh..",
      "..hSSSSSSSSSSh..",
      "..SSSSSSSSSSSS..",
      "..SSSSSSSSSSSS..",
      "..SSEESSSSEESS..",
      "..SSSSSSSSSSSS..",
      "..SSPPPPPPPPSS..",
      "..SSSSQQQQSSSS..",
      "...SSSSSSSSSS...",
      ".....sSSSSs.....",
      "...TTTTTTTTTT...",
      "..TTTtTTTTtTTT..",
      ".TTTTTTTTTTTTTT.",
      ".TTTTTTTTTTTTTT.",
      "..TTTTTTTTTTTT..",
    ],
  },
  grace: {
    pal: { H: "#C9C3D6", h: "#E6E2EC", S: "#F0C5A2", s: "#D9A77E", E: EY, P: "#B5663C", B: "#FF9F80", T: "#B05BD6", t: "#8E3FB0" },
    map: [
      "...HHHHHHHHHH...",
      "..HhhhhhhhhhhH..",
      ".HhhhhhhhhhhhhH.",
      "..hSSSSSSSSSSh..",
      "..hSSSSSSSSSSh..",
      "..hSSEESSEESSh..",
      "..hSSSSSSSSSSh..",
      "..hSBSSSSSSBSh..",
      "..hSSSPPPPSSSh..",
      "...sSSSSSSSSs...",
      ".....sSSSSs.....",
      "...TTTTTTTTTT...",
      "..TTTtTTTTtTTT..",
      ".TTTTTTTTTTTTTT.",
      ".TTTTTTTTTTTTTT.",
      "..TTTTTTTTTTTT..",
    ],
  },
};
