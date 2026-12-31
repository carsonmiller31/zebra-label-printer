'use strict';
/*
 * A count copied out of Tabulora ("Copy all"), read into what the Bottle Label
 * form holds. The shape is Tabulora's contract, `tabulora.count` version 1: a
 * list of NDCs, each with a list of the bottles poured from. One label carries
 * one lot, so each bottle of each NDC is its own entry here.
 */
var Tabulora = (function () {
  const NDC_ = typeof NDC !== 'undefined' ? NDC : require('./ndc.js');
  const GS1_ = typeof GS1 !== 'undefined' ? GS1 : require('./gs1.js');

  const str = (v) => (v == null ? '' : String(v).trim());

  /** ALL CAPS → Title Case, as the FDA lookup does for the same words. */
  const tidy = (v) => (str(v) === str(v).toUpperCase()
    ? str(v).toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
    : str(v));

  /** Is this text meant to be a Tabulora count? (It may still be unreadable.) */
  const looksLike = (text) => /"format"\s*:\s*"tabulora\.count"/.test(String(text || ''));

  /** The NDC as the form wants it: the first spelling that settles all 10 digits. */
  function ndcOf(entry, bottle) {
    const gtin = str(bottle.gtin);
    const fromCode = gtin && GS1_.validGtin(gtin) ? NDC_.embeddedNdc10(gtin) : '';
    for (const text of [str(entry.ndc), fromCode]) {
      const r = text ? NDC_.resolve(text) : null;
      if (r && r.ndc10) return text;
    }
    // Ambiguous or missing: hand over what there is and let the FDA settle it.
    return str(entry.ndc) || str(entry.ndc11);
  }

  function drugOf(d) {
    const name = str(d.name);
    const generic = str(d.genericName);
    let strength = str(d.strength);
    // "Atorvastatin 20 mg" under the name "Atorvastatin Calcium" → "20 mg".
    if (generic && strength.toLowerCase().startsWith(`${generic.toLowerCase()} `) && !strength.includes('/ ')) {
      strength = strength.slice(generic.length).trim();
    }
    return {
      name,
      ingredient: generic,
      generic: generic && !name.toLowerCase().includes(generic.toLowerCase()) ? generic : '',
      strength,
      form: tidy(d.form),
      labeler: str(d.manufacturer),
    };
  }

  /** → { error } or { rxNumber, voided, drug, entries } */
  function read(text) {
    let data;
    try {
      data = JSON.parse(String(text).trim());
    } catch {
      return { error: "That Tabulora count didn't copy completely. Copy it again." };
    }
    if (!data || data.format !== 'tabulora.count') return { error: "That isn't a Tabulora count." };
    if (data.version !== 1) {
      return { error: 'This count is from a newer Tabulora. Update Pharmacy Tools.' };
    }

    const entries = [];
    for (const n of Array.isArray(data.ndcs) ? data.ndcs : []) {
      const bottles = n.bottles && n.bottles.length ? n.bottles : [{}];
      for (const b of bottles) {
        const expiry = GS1_.parseExpiry(b.expiration);
        entries.push({
          ndc: ndcOf(n, b),
          lot: str(b.lot),
          exp: expiry && !expiry.error ? expiry.display : str(b.expiration),
          serial: str(b.serial),
          // Tabulora counts per NDC, not per bottle: with two bottles under
          // one NDC there's no knowing how many came out of each.
          qty: bottles.length === 1 && n.quantity > 0 ? String(n.quantity) : '',
          shared: bottles.length > 1 ? { quantity: n.quantity, bottles: bottles.length } : null,
        });
      }
    }
    if (!entries.length) return { error: 'That count has no NDC in it.' };

    return {
      rxNumber: str(data.rxNumber),
      voided: data.voided === true,
      drug: drugOf(data.drug || {}),
      entries,
    };
  }

  /**
   * Is the FDA's product for this NDC a different drug from the one counted?
   * Goes by the first word of the counted generic (or name), so a brand, a salt
   * or a longer spelling of the same drug still matches.
   */
  function differs(drug, facts) {
    const word = (str(drug.ingredient) || str(drug.name)).toLowerCase().match(/[a-z]{3,}/);
    const theirs = [facts.name, facts.generic, facts.strength].join(' ').toLowerCase();
    return !!word && !!str(facts.name) && !theirs.includes(word[0]);
  }

  return { looksLike, read, differs };
})();

if (typeof module !== 'undefined') module.exports = Tabulora;
