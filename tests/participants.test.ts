import { describe, expect, it } from "vitest";
import { attendanceBreakdown, parseAttendanceCsv, publicEvent } from "@/lib/participants";

describe("feuille de présence (CSV)", () => {
  it("lit Nom, Organisation, Communauté avec point-virgule et ignore les doublons", () => {
    const r = parseAttendanceCsv("\uFEFFNom;Organisation;Communauté\nAma K.;Université de Lomé;LPT\n\"Kossi, A.\";;NoCodeurs\nama k.;x;y\n;;\n");
    expect(r.participants).toHaveLength(2);
    expect(r.participants[1]).toEqual({ name: "Kossi, A.", organisation: null, community: "NoCodeurs" });
    expect(r.skipped).toBe(2);
  });

  it("assemble Prénom + Nom", () => {
    const r = parseAttendanceCsv("Prénom,Nom,Structure\nAfi,Mensah,IFT\n");
    expect(r.participants[0]).toMatchObject({ name: "Afi Mensah", organisation: "IFT" });
  });

  it("refuse un fichier sans colonne Nom", () => {
    expect(() => parseAttendanceCsv("Email,Téléphone\na@b.c,1\n")).toThrow(/Nom/);
  });

  it("répartit sans nom et masque la liste nominative en lecture publique", () => {
    const participants = [{ name: "A", organisation: "X" }, { name: "B", organisation: "X" }, { name: "C" }];
    expect(attendanceBreakdown(participants)).toEqual([{ label: "X", count: 2 }, { label: "Non précisé", count: 1 }]);
    const pub = publicEvent({ id: "e", participants }, false) as Record<string, unknown>;
    expect(pub.participants).toBeUndefined();
    expect(pub.participantsCount).toBe(3);
    expect(publicEvent({ id: "e", participants }, true).participants).toHaveLength(3);
  });
});
