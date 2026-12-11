import * as XLSX from "xlsx";
import type { DemandeData } from "./extract";

export function buildWorkbook(d: DemandeData): ArrayBuffer {
  const ouiNon = (b: boolean) => (b ? "Oui" : "Non");

  const rows: (string | number)[][] = [
    ["Champ", "Valeur"],
    ["N° demande d'autorisation", d.numeroDA],
    ["Transporteur", d.transporteur],
    ["Mandataire", d.mandataire],
    ["Agissant", d.agissant],
    ["Catégorie de convoi", d.categorie],
    ["Type de transport", d.typeTransport],
    ["Caractéristiques maximales en charge - Masse totale roulante (kg)", d.enCharge.ptr],
    ["Caractéristiques maximales en charge - Longueur (mm)", d.enCharge.longueur],
    ["Caractéristiques maximales en charge - Largeur (mm)", d.enCharge.largeur],
    ["Caractéristiques maximales en charge - Hauteur (mm)", d.enCharge.hauteur],
    ["Caractéristiques maximales à vide - Poids à vide (kg)", d.aVide.poids],
    ["Caractéristiques maximales à vide - Longueur (mm)", d.aVide.longueur],
    ["Caractéristiques maximales à vide - Largeur (mm)", d.aVide.largeur],
    ["Caractéristiques maximales à vide - Hauteur (mm)", d.aVide.hauteur],
    ["Charge maximale à l'essieu (kg)", d.chargeEssieu],
    ["Distance inter-essieux minimale (mm)", d.distanceInterEssieux],
    ["Nature et durée de l'autorisation demandée - Type", d.natureAutorisation],
    ["Nature et durée de l'autorisation demandée - Date de début", d.dateDebut],
    ["Nature et durée de l'autorisation demandée - Durée (mois)", d.dureeMois],
    ["Nature et durée de l'autorisation demandée - Nombre de voyages", d.nbVoyages],
    ["Trajet - Approche à vide", ouiNon(d.trajets.approcheAVide.checked)],
    ["Trajet - Approche à vide - De", d.trajets.approcheAVide.de],
    ["Trajet - Approche à vide - À", d.trajets.approcheAVide.a],
    ["Trajet - Trajet en charge", ouiNon(d.trajets.trajetEnCharge.checked)],
    ["Trajet - Trajet en charge - De", d.trajets.trajetEnCharge.de],
    ["Trajet - Trajet en charge - À", d.trajets.trajetEnCharge.a],
    ["Trajet - Retour à vide", ouiNon(d.trajets.retourAVide.checked)],
    ["Trajet - Retour à vide - De", d.trajets.retourAVide.de],
    ["Trajet - Retour à vide - À", d.trajets.retourAVide.a],
    ["Trajet - Aller et retour identiques à vide", ouiNon(d.trajets.allerRetourAVide.checked)],
    ["Trajet - Aller et retour identiques à vide - De", d.trajets.allerRetourAVide.de],
    ["Trajet - Aller et retour identiques à vide - À", d.trajets.allerRetourAVide.a],
    ["Trajet - Aller et retour identiques en charge", ouiNon(d.trajets.allerRetourEnCharge.checked)],
    ["Trajet - Aller et retour identiques en charge - De", d.trajets.allerRetourEnCharge.de],
    ["Trajet - Aller et retour identiques en charge - À", d.trajets.allerRetourEnCharge.a],
  ];

  const wb = XLSX.utils.book_new();

  const wsData = XLSX.utils.aoa_to_sheet(rows);
  wsData["!cols"] = [{ wch: 65 }, { wch: 45 }];
  XLSX.utils.book_append_sheet(wb, wsData, "Données");

  const itinRows: (string | number)[][] = [
    ["À vide", "En charge", "N° département", "Itinéraire (voies publiques et localités traversées)"],
    ...d.itineraire73.map((r) => [ouiNon(r.aVide), ouiNon(r.enCharge), r.dept, r.itineraire]),
  ];
  const wsItin = XLSX.utils.aoa_to_sheet(itinRows);
  wsItin["!cols"] = [{ wch: 10 }, { wch: 12 }, { wch: 15 }, { wch: 120 }];
  XLSX.utils.book_append_sheet(wb, wsItin, "Itinéraire 73");

  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return out;
}
