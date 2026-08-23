// Add the three interactive privacy entries at the top of PRIVACY_SECTIONS.
const fs = require("fs");
const f = "src/components/legal/legal-page.tsx";
let s = fs.readFileSync(f, "utf8");
if (s.includes('id: "at-a-glance"')) {
  console.log("already present");
  process.exit(0);
}
const anchor = "const PRIVACY_SECTIONS: LegalSection[] = [";
const i = s.indexOf(anchor);
const entries = `  {
    id: "at-a-glance",
    title: "At a glance",
    icon: <Eye className="h-3.5 w-3.5" />,
    body: <PrivacyGlance />,
  },
  {
    id: "how-you-use-rankly",
    title: "What happens when you use Rankly",
    icon: <ServerCog className="h-3.5 w-3.5" />,
    body: <PrivacyTimeline />,
  },
  {
    id: "data-categories",
    title: "Data categories",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: <DataCategoriesAccordion />,
  },
`;
s = s.slice(0, i + anchor.length) + "\n" + entries + s.slice(i + anchor.length);
fs.writeFileSync(f, s, "utf8");
console.log("entries added");
