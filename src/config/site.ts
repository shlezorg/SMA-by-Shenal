/**
 * Public-facing academy details. Only facts the academy has confirmed belong
 * here; anything not yet supplied (phone, social links, biography) is left
 * out rather than guessed, and the pages hide the matching sections.
 */
export const site = {
  name: "SMA by Shenal",
  legalName: "Smart Maths Academy",
  tagline: "Step-by-step mathematics for Sri Lankan school students.",
  educator: {
    name: "Shenal",
    role: "Founder & Lead Educator",
    organisation: "SMA by Shenal / Smart Maths Academy",
    photo: {
      src: "/images/educator/educator-portrait.jpg",
      alt: "Shenal, founder and lead educator of SMA by Shenal, wearing a white blazer",
      width: 979,
      height: 979,
    },
  },
  timeZone: "Asia/Colombo",
} as const;
