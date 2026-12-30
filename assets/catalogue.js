/* CAKE DÉLICE — catalogue, prix et règles de commande.
   SOURCE UNIQUE : la page Commander l'utilise pour AFFICHER le prix, le serveur de paiement pour le RECALCULER.
   Modifier ici, puis copier dans worker-paiement-cake (npm run sync). Montants en centimes. */
(function (racine) {
  "use strict";
  var N = "\u00a0"; // espace insécable

  var TYPES = { layer: "Layer cake", bento: "Bento cake", cookies: "Cookies", surmesure: "Gâteau sur-mesure", autre: "Autre pâtisserie" };
  var DELAI = { layer: 5, surmesure: 5, bento: 2, cookies: 2, autre: 2 }; // jours
  var MAX_JOUR = 5;       // commandes payées en ligne par jour (réponse de Lise, 29/12/2026)
  var ACOMPTE = 40;       // %
  var MAX_GATEAUX = 6;
  var HORIZON = 330;      // on ne réserve pas plus loin (jours)

  // enLigne:false = sur devis (18 parts et plus)
  var TAILLES = {
    "bento": { lib: "1 à 2 parts (bento)", prix: 1500, type: "bento" },
    "2-4": { lib: "2 à 4 parts", prix: 2000 }, "4-6": { lib: "4 à 6 parts", prix: 3000 },
    "6-8": { lib: "6 à 8 parts", prix: 4000 }, "8-10": { lib: "8 à 10 parts", prix: 5000 },
    "10-12": { lib: "10 à 12 parts", prix: 6000 }, "14-16": { lib: "14 à 16 parts", prix: 7000 },
    "16-18": { lib: "16 à 18 parts", prix: 8000 },
    "18-20": { lib: "18 à 20 parts", prix: 9000, enLigne: false },
    "30": { lib: "30 parts", prix: 12000, enLigne: false }, "40": { lib: "40 parts", prix: 15000, enLigne: false }
  };
  var SAVEURS = ["Framboise", "Nutella crispy", "Framboise & chocolat blanc", "Chocolat", "Mangue-passion", "Spéculoos"];
  var COOKIES = {
    "Chocolat blanc": 300, "Trois chocolat": 300, "Framboise-chocolat blanc": 300,
    "Nutella": 400, "Spéculoos": 400, "Pistache": 400
  };
  var FOURRES = ["Nutella", "Spéculoos", "Pistache"], BASES = ["Chocolat noir", "Chocolat blanc"];

  /* Grille « Tarifs des suppléments » de Lise (PDF reçu le 29/12/2026).
     choix = une option ; oui = case à cocher ; nombre = quantité ; texte = mots à écrire. */
  var SUPPLEMENTS = [
    { id: "ecriture", lib: "Écriture sur le gâteau", type: "texte", prix: 0, max: 80, ex: "Ex. Joyeux anniversaire Emma" },
    { id: "or", lib: "Feuille d'or et perles de sucre", type: "choix", options: { petite: ["Petite quantité", 0], grande: ["Grande quantité", 100] } },
    { id: "topper", lib: "Topper", type: "choix", options: { "hb-petit": ["Petit « Happy Birthday »", 300], "genre": ["Petit « Boy or Girl »", 300], "hb-grand": ["Grand « Happy Birthday »", 500] } },
    { id: "prenom", lib: "Prénom en lettres", type: "texte", prix: 50, max: 20, ex: "Ex. Emma" },
    { id: "enfant", lib: "Topper enfant", type: "choix", options: { petit: ["Petit format", 100], moyen: ["Format moyen", 300], grand: ["Grand format", 500] }, detail: "Quel thème ?" },
    { id: "figurines", lib: "Figurines enfant", type: "nombre", max: 12, aide: "0,50" + N + "€ pièce, 1" + N + "€ les 3", prixPour: function (n) { return Math.floor(n / 3) * 100 + (n % 3) * 50; }, detail: "Quel thème ?" },
    { id: "bougies", lib: "Bougies (lot de 3)", type: "nombre", max: 20, aide: "1" + N + "€ le lot", prixPour: function (n) { return n * 100; } },
    { id: "noeuds", lib: "Nœuds décoratifs", type: "nombre", max: 40, aide: "0,20" + N + "€ pièce", prixPour: function (n) { return n * 20; } },
    { id: "boules", lib: "Boules décoratives", type: "choix", options: { "15": ["Jusqu'à 15 pièces", 100], "plus": ["Plus de 15 pièces", 300] }, detail: "Quelles couleurs ?" },
    { id: "couronne", lib: "Petite couronne", type: "oui", prix: 100 },
    { id: "maternite", lib: "Topper future maman et son conjoint", type: "oui", prix: 100 },
    { id: "feuille", lib: "Feuille de sucre imprimée A4 (texte)", type: "choix", options: { "1": ["1 feuille", 1000], "2": ["2 feuilles", 2000] }, detail: "Quel texte imprimer ?", detailMax: 300 },
    { id: "pochage", lib: "Pochage très travaillé ou décor en pâte à sucre", type: "oui", prix: 300, photo: "assets/photos/pochage-travaille.jpg", alt: "Exemple : gâteau blanc entouré de volutes et de volants de crème" }
  ];

  /* Livraison : zones par distance de route depuis le centre de Valence — liste validée par Lise (29/12/2026) */
  var LIVRAISON = [
    { id: "valence", lib: "Valence", prix: 200, offertDes: 3000, communes: ["Valence"] },
    { id: "z10", lib: "Jusqu'à 10 km", prix: 500, communes: ["Beaumont-lès-Valence", "Bourg-lès-Valence", "Chabeuil", "Cornas", "Guilherand-Granges", "Malissard", "Pont-de-l'Isère", "Portes-lès-Valence", "Saint-Marcel-lès-Valence", "Saint-Péray", "Soyons", "Toulaud"] },
    { id: "z25", lib: "De 10 à 25 km", prix: 800, communes: ["Alboussière", "Alixan", "Allex", "Ambonil", "Barbières", "Barcelonne", "Beauchastel", "Beaumont-Monteux", "Beauvallon", "Bésayes", "Bourg-de-Péage", "Champis", "Chanos-Curson", "Chantemerle-les-Blés", "Charmes-sur-Rhône", "Charpey", "Châteaubourg", "Châteaudouble", "Châteauneuf-sur-Isère", "Chatuzange-le-Goubet", "Chavannes", "Clérieux", "Combovin", "Crozes-Hermitage", "Érôme", "Étoile-sur-Rhône", "Gervans", "Gilhac-et-Bruzac", "Glun", "Granges-les-Beaumont", "La Baume-Cornillane", "La Roche-de-Glun", "La Voulte-sur-Rhône", "Larnage", "Livron-sur-Drôme", "Marsaz", "Mauves", "Mercurol-Veaunes", "Montéléger", "Montélier", "Montmeyran", "Montoison", "Montvendre", "Mours-Saint-Eusèbe", "Ourches", "Peyrus", "Plats", "Rochefort-Samson", "Romans-sur-Isère", "Saint-Bardoux", "Saint-Georges-les-Bains", "Saint-Jean-de-Muzols", "Saint-Laurent-du-Pape", "Saint-Romain-de-Lerps", "Saint-Sylvestre", "Saint-Vincent-la-Commanderie", "Tain-l'Hermitage", "Tournon-sur-Rhône", "Upie"] },
    { id: "z35", lib: "De 25 à 35 km", prix: 1000, communes: ["Arras-sur-Rhône", "Arthémonay", "Baix", "Bathernay", "Beauregard-Baret", "Boffres", "Bren", "Chabrillan", "Charmes-sur-l'Herbasse", "Châteauneuf-de-Vernoux", "Châtillon-Saint-Jean", "Cheminas", "Claveyson", "Cliousclat", "Colombier-le-Jeune", "Crest", "Divajeu", "Dunière-sur-Eyrieux", "Étables", "Eurre", "Eymeux", "Flaviac", "Génissieux", "Geyssans", "Gilhoc-sur-Ormèze", "Grane", "Hostun", "Jaillans", "La Baume-d'Hostun", "La Roche-sur-Grane", "Laveyron", "Le Chaffal", "Le Chalon", "Le Pouzin", "Lemps", "Loriol-sur-Drôme", "Marches", "Margès", "Mirmande", "Ozon", "Parnans", "Peyrins", "Ponsas", "Ratières", "Rompon", "Saint-Barthélemy-de-Vals", "Saint-Barthélemy-Grozon", "Saint-Barthélemy-le-Plain", "Saint-Donat-sur-l'Herbasse", "Saint-Fortunat-sur-Eyrieux", "Saint-Julien-en-Saint-Alban", "Saint-Lattier", "Saint-Paul-lès-Romans", "Saint-Uze", "Saint-Vallier", "Saint-Vincent-de-Durfort", "Sarras", "Saulce-sur-Rhône", "Sécheras", "Serves-sur-Rhône", "Triors", "Vaunaveys-la-Rochette", "Vernoux-en-Vivarais", "Vion"] }
  ];

  // Périodes sans livraison (mêmes dates que worker-live/build.py pour les demandes de devis)
  var FERMETURES = [{ du: "2026-12-21", au: "2026-12-28", texte: "Fermeture du 21 au 28 décembre", retour: "de retour le mardi 29 décembre" }];

  /* ---------- outils ---------- */
  function a(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function txt(v, max) { return typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : ""; }
  function entier(v, max) { return typeof v === "number" && v % 1 === 0 && v >= 0 && v <= max ? v : -1; }
  function euros(c) { return (c % 100 ? (c / 100).toFixed(2).replace(".", ",") : String(c / 100)) + N + "€"; }
  function zoneDe(commune) { for (var i = 0; i < LIVRAISON.length; i++) if (LIVRAISON[i].communes.indexOf(commune) >= 0) return LIVRAISON[i]; return null; }
  function fermeture(iso) { for (var i = 0; i < FERMETURES.length; i++) if (iso >= FERMETURES[i].du && iso <= FERMETURES[i].au) return FERMETURES[i]; return null; }

  function supplements(s, err, ou) {
    var out = [];
    if (!s || typeof s !== "object") return out;
    SUPPLEMENTS.forEach(function (d) {
      if (!a(s, d.id)) return;
      var v = s[d.id], lib, prix;
      if (d.type === "texte") { v = txt(v, d.max); if (!v) return; lib = d.lib + N + ": « " + v + " »"; prix = d.prix; }
      else if (d.type === "oui") { if (v !== true) return; lib = d.lib; prix = d.prix; }
      else if (d.type === "choix") { if (!v) return; if (typeof v !== "string" || !a(d.options, v)) { err.push(ou + "option inconnue."); return; } lib = d.lib + ", " + d.options[v][0].charAt(0).toLowerCase() + d.options[v][0].slice(1); prix = d.options[v][1]; }
      else { var n = entier(v, d.max); if (n < 0) { err.push(ou + "quantité incorrecte (" + d.lib.toLowerCase() + ")."); return; } if (!n) return; lib = n + " × " + d.lib.charAt(0).toLowerCase() + d.lib.slice(1); prix = d.prixPour(n); }
      if (d.detail) {
        var t = txt(s[d.id + "_detail"], d.detailMax || 80);
        if (!t) { err.push(ou + "précisez « " + d.lib + " »" + N + ": " + d.detail.charAt(0).toLowerCase() + d.detail.slice(1)); return; }
        lib += " (" + t + ")";
      }
      out.push({ lib: lib, prix: prix });
    });
    return out;
  }

  /* Calcule toute la commande.
     erreurs = à corriger par le client ; devis = raisons pour lesquelles le paiement direct est impossible. */
  function calculer(cmd) {
    var err = [], devis = [], lignes = [], prixCookies = [], cookiesTxt = [], delai = 2, gs = cmd && Array.isArray(cmd.gateaux) ? cmd.gateaux : [];
    if (!gs.length) err.push("Choisissez votre gâteau.");
    if (gs.length > MAX_GATEAUX) { err.push("6 gâteaux au maximum par commande."); gs = gs.slice(0, MAX_GATEAUX); }
    gs.forEach(function (g, i) {
      var ou = gs.length > 1 ? "Gâteau " + (i + 1) + N + ": " : "";
      if (!g || !g.type || !a(TYPES, g.type)) { err.push(ou + "choisissez le type de gâteau."); return; }
      delai = Math.max(delai, DELAI[g.type]);
      if (g.type === "surmesure" || g.type === "autre") { devis.push(TYPES[g.type]); return; }
      if (g.type === "cookies") {
        var nb = 0;
        (Array.isArray(g.cookies) ? g.cookies.slice(0, 20) : []).forEach(function (c) {
          if (!c || typeof c.saveur !== "string" || !a(COOKIES, c.saveur)) { err.push(ou + "cookie inconnu."); return; }
          var q = entier(c.qty, 99); if (q < 0) { err.push(ou + "quantité de cookies incorrecte."); return; }
          if (!q) return;
          var f = FOURRES.indexOf(c.saveur) >= 0;
          if (f && BASES.indexOf(c.base) < 0) { err.push(ou + "choisissez la base du cookie " + c.saveur + "."); return; }
          nb += q; for (var k = 0; k < q; k++) prixCookies.push(COOKIES[c.saveur]);
          cookiesTxt.push(q + " × " + c.saveur + (f ? " (base " + c.base.toLowerCase() + ")" : ""));
        });
        if (!nb) err.push(ou + "ajoutez au moins un cookie.");
        return;
      }
      if (g.parts === "nsp") { devis.push("taille à conseiller"); return; }
      if (!g.parts || typeof g.parts !== "string" || !a(TAILLES, g.parts) || (TAILLES[g.parts].type === "bento") !== (g.type === "bento")) { err.push(ou + "choisissez le nombre de parts."); return; }
      if (TAILLES[g.parts].enLigne === false) { devis.push("gâteau de " + TAILLES[g.parts].lib); return; }
      if (g.saveur === "autre") { devis.push("saveur personnalisée"); return; }
      if (SAVEURS.indexOf(g.saveur) < 0) { err.push(ou + "choisissez une saveur."); return; }
      var sup = supplements(g.supp, err, ou), prix = TAILLES[g.parts].prix;
      lignes.push({ lib: TYPES[g.type] + ", " + TAILLES[g.parts].lib + ", " + g.saveur, prix: prix, sup: sup, total: sup.reduce(function (t, x) { return t + x.prix; }, prix) });
    });
    if (prixCookies.length) {
      // 3 achetés, le 4e offert (les moins chers)
      prixCookies.sort(function (x, y) { return x - y; });
      var off = Math.floor(prixCookies.length / 4), brut = prixCookies.reduce(function (t, x) { return t + x; }, 0), rem = 0;
      for (var k = 0; k < off; k++) rem += prixCookies[k];
      lignes.push({ lib: prixCookies.length + (prixCookies.length > 1 ? " cookies" : " cookie") + " (" + cookiesTxt.join(", ") + ")", prix: brut, sup: off ? [{ lib: off + (off > 1 ? " cookies offerts" : " cookie offert"), prix: -rem }] : [], total: brut - rem });
    }
    var sousTotal = lignes.reduce(function (t, l) { return t + l.total; }, 0), livraison = 0, zone = null;
    if (cmd && cmd.mode === "livraison") {
      if (cmd.commune === "autre") devis.push("livraison hors de nos communes");
      else if (!(zone = zoneDe(cmd.commune))) err.push("Choisissez votre commune de livraison.");
      else livraison = zone.offertDes && sousTotal >= zone.offertDes ? 0 : zone.prix;
    } else if (!cmd || cmd.mode !== "retrait") err.push("Choisissez livraison ou retrait.");
    var total = sousTotal + livraison;
    return { ok: !err.length && !devis.length && total > 0, erreurs: err, devis: devis, lignes: lignes, sousTotal: sousTotal, livraison: livraison, zone: zone ? zone.id : null, total: total, acompte: Math.round(total * ACOMPTE / 100), delai: delai, nbCookies: prixCookies.length };
  }

  racine.CATALOGUE_CAKE = { TYPES: TYPES, DELAI: DELAI, MAX_JOUR: MAX_JOUR, ACOMPTE: ACOMPTE, MAX_GATEAUX: MAX_GATEAUX, HORIZON: HORIZON, TAILLES: TAILLES, SAVEURS: SAVEURS, COOKIES: COOKIES, SUPPLEMENTS: SUPPLEMENTS, LIVRAISON: LIVRAISON, FERMETURES: FERMETURES, calculer: calculer, euros: euros, txt: txt, fermeture: fermeture, zoneDe: zoneDe };
})(globalThis);
