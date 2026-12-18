/**
 * Public-facing academy details. Only facts the academy has confirmed belong
 * here, as supplied by the academy (2026-12-18). Anything not supplied is
 * left out rather than guessed.
 */
export const site = {
  name: "SMA by Shenal",
  legalName: "Smart Maths Academy",
  tagline: "Step-by-step mathematics for Sri Lankan school students.",
  motto: "Learn Smart. Think Better. Achieve More.",
  contact: {
    phoneDisplay: "+94 74 392 4573",
    phoneHref: "tel:+94743924573",
    whatsappHref: "https://wa.me/94743924573",
    facebookName: "Smart Maths Academy by Shenal",
    facebookHref: "https://www.facebook.com/SmartMathsAcademybyShenal",
  },
  educator: {
    /** Short name used in running text and the brand ("SMA by Shenal"). */
    name: "Shenal",
    fullName: "Kavishka Shenal",
    role: "Founder & Mathematics Educator",
    organisation: "SMA by Shenal / Smart Maths Academy",
    photo: {
      src: "/images/educator/educator-portrait.jpg",
      alt: "Kavishka Shenal, founder and mathematics educator of SMA by Shenal, wearing a white blazer",
      width: 979,
      height: 979,
    },
  },
  timeZone: "Asia/Colombo",
} as const;
