// Adding a prod from a YouTube link (docs/PHONE-SYNC.md, /v1/prods). Kept
// apart from the other string files, like captureStrings.ts.
import { dict, tr } from "./lib/i18n";

const NB = " "; // narrow no-break space before : ; ? ! in French

const P = dict(
  {
    dockLink: "Link",
    addLink: "Add a YouTube link",
    saveTitle: "Save this prod",
    sharedFrom: "Shared from YouTube",
    link: "Link",
    linkPlaceholder: "Paste a YouTube link",
    paste: "Paste",
    found: "YouTube video found",
    play: "Play it to check",
    name: "Name",
    namePlaceholder: "What you call this prod",
    noTitle: "YouTube did not pass a title. You can leave it empty: the link is what gets saved.",
    keeps: "Hivo keeps the link, never the audio.",
    save: "Save to my prods",
    notPaired: "Not paired yet: the link is kept here and goes once this phone is paired.",
    bad: "This is not a YouTube video link. Paste a watch link, a youtu.be link or a Shorts link.",
    keepIdea: "Keep it as an idea",
    keepIdeaInstead: "Keep it as an idea instead",
    already: "Already in your saved prods",
    savedAs: (title: string): string => `You saved this one as "${title}".`,
    openSaved: "Open the saved prod",
    queued: "Already added on this phone. It goes to your computer at the next sync.",
    prodLabel: "Prod link",
    untitled: "YouTube link",
    toast: "Prod link kept",
  },
  {
    dockLink: "Lien",
    addLink: "Ajouter un lien YouTube",
    saveTitle: "Enregistrer cette prod",
    sharedFrom: "Partagé depuis YouTube",
    link: "Lien",
    linkPlaceholder: "Colle un lien YouTube",
    paste: "Coller",
    found: "Vidéo YouTube trouvée",
    play: "L'écouter pour vérifier",
    name: "Nom",
    namePlaceholder: "Comment tu appelles cette prod",
    noTitle: `YouTube n'a pas transmis de titre. Tu peux laisser vide${NB}: c'est le lien qui est enregistré.`,
    keeps: "Hivo garde le lien, jamais l'audio.",
    save: "Enregistrer dans mes prods",
    notPaired: `Pas encore associé${NB}: le lien reste ici et part dès que ce téléphone est associé.`,
    bad: "Ce n'est pas un lien de vidéo YouTube. Colle un lien watch, un lien youtu.be ou un lien Shorts.",
    keepIdea: "Le garder comme idée",
    keepIdeaInstead: "Plutôt le garder comme idée",
    already: "Déjà dans tes prods enregistrées",
    savedAs: (title: string) => `Tu l'as enregistrée sous «${NB}${title}${NB}».`,
    openSaved: "Ouvrir la prod enregistrée",
    queued: "Déjà ajouté sur ce téléphone. Il part vers ton ordinateur à la prochaine synchro.",
    prodLabel: "Lien de prod",
    untitled: "Lien YouTube",
    toast: "Lien de prod gardé",
  },
);

export const p = () => tr(P);
