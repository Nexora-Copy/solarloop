# Real-World Operator Confirmations — PV CYCLE Belgium (Dec 2026, Redacted)

*Personal contact details and employee names are redacted for privacy. PV CYCLE Belgium granted written permission (18 Dec 2026) to state in this school project that PV CYCLE Belgium handles solar panel recycling in Belgium and acts as the collective management body for discarded solar panels. These replies are factual clarifications, not an endorsement of SolarLoop.*

---

## 1. Confirmation of the 40-Panel Routing Rule & Website Review Promise (17 Dec 2026)

- **Context:** SolarLoop's typed fact registry (`site/data/facts.json`) flagged that PV CYCLE Belgium's website gave two different wordings at exactly 40 panels (`"vanaf 40 panelen"` on the FAQ vs `"meer dan 40"` on the pickup page). We emailed PV CYCLE Belgium on 16 Dec 2026 (19:39 UTC) asking which rule applies at exactly 40 panels.
- **Reply received:** 17 Dec 2026, 07:13 UTC (~11.5 hours later), from PV CYCLE Belgium.

### Original Dutch (redacted)
> Op je vraag: "vanaf 40" en "meer dan 40" bedoelen bij ons hetzelfde. Bij precies 40 panelen kan je dus ophaling aanvragen en hoef je ze niet zelf naar een inzamelpunt te brengen. Onder de 40 panelen breng je ze naar een inzamelpunt.
>
> Je hoeft op je pagina dus niet meer beide opties bij 40 te tonen: bij 40 of meer panelen is het ophaling. Die twee formuleringen op onze website zullen we nakijken zodat ze overal hetzelfde zeggen.

### English translation
> On your question: "from 40" and "more than 40" mean the same to us. At exactly 40 panels you can request pickup and do not need to bring them to a collection point yourself. Below 40 panels you bring them to a collection point.
>
> So on your page you no longer need to show both options at 40: at 40 or more panels it is pickup. We will review those two wordings on our website so they say the same everywhere.

- **Action taken in SolarLoop (`SPEC.md` v1.19):** Updated `route()` in `site/triage.js` and `route_panel_limit` in `site/data/facts.json` via our test-first process (`tests/sealed/pvcycle_40_v119.test.mjs`, 8/8 passing).

---

## 2. Confirmation That Handed-Over Panels Are Not Tested for Reuse (18 Dec 2026)

- **Context:** In a follow-up reply, we thanked PV CYCLE Belgium, asked permission to name PV CYCLE Belgium in the school project, and asked whether they know what share of panels arriving in Flanders still work.
- **Reply received:** 18 Dec 2026, from PV CYCLE Belgium.

### Original Dutch (redacted)
> U mag in uw schoolproject vermelden dat PV CYCLE Belgium in België instaat voor de recyclage van zonnepanelen en optreedt als collectief beheersorganisme voor afgedankte zonnepanelen.
>
> Wat je bijkomende vraag betreft: wij testen niet of de zonnepanelen die bij ons binnenkomen nog werken. Alle zonnepanelen die aan ons worden overgedragen, worden beschouwd als afval en gaan naar het recyclagetraject. Daarom beschikken we niet over een percentage van de binnengekomen zonnepanelen dat nog functioneert.

### English translation
> You may state in your school project that PV CYCLE Belgium handles the recycling of solar panels in Belgium and acts as the collective management body for discarded solar panels.
>
> Regarding your additional question: we do not test whether the solar panels that arrive at our facilities still work. All solar panels handed over to us are treated as waste and go into the recycling stream. Therefore we do not have a percentage of incoming solar panels that still function.

- **Why this matters:** It confirms in writing from Belgium's collective PV take-back body that **reuse screening must happen before handover** — once a working panel enters the collection stream, it is treated as waste and is not tested by PV CYCLE for whether it still works.
