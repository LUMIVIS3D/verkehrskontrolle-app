import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, Lock, Trash2, FileText, Mail } from 'lucide-react';

export default function PrivacyPage() {
  const navigate = useNavigate();
  return (
    <div className="px-4 pt-6 pb-12 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="p-2 -ml-2 btn-ghost rounded-xl">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Datenschutzerklärung</h1>
      </div>

      <div className="space-y-6 text-sm text-slate-700 dark:text-slate-300">
        <Section icon={ShieldCheck} title="Verantwortliche Stelle">
          <p>
            Diese Applikation wird von der Kantonspolizei betrieben. Für Datenschutzfragen:
            datenschutz@police.ch
          </p>
        </Section>

        <Section icon={Lock} title="Grundsatz der Datensparsamkeit (Art. 6 revDSG)">
          <p>
            Wir erheben ausschliesslich Daten, die für die Durchführung der Verkehrskontrolle
            zwingend erforderlich sind. Es werden keine Profildaten, Standortdaten über den
            Kontrollzeitpunkt hinaus oder sonstige nicht notwendige Informationen gespeichert.
          </p>
        </Section>

        <Section icon={FileText} title="Verarbeitete Daten">
          <ul className="list-disc list-inside space-y-1 mt-2">
            <li>Personalien der kontrollierten Person (nur aus dem Protokoll, temporär)</li>
            <li>Fahrzeugdaten (Kennzeichen, Marke, Modell)</li>
            <li>GPS-Koordinaten des Kontrollstandorts</li>
            <li>Kontrollresultate (Checkliste, Feststellungen, Massnahmen)</li>
            <li>Name und Dienstnummer des protokollierenden Beamten</li>
          </ul>
        </Section>

        <Section icon={Trash2} title="72-Stunden-Löschkonzept">
          <p>
            Alle Protokolldaten werden automatisch und unwiderruflich <strong>72 Stunden</strong> nach
            Erstellung gelöscht. Die Löschung erfolgt auf Datenbankebene durch einen automatisierten
            Prozess. Eine manuelle Verlängerung ist nicht möglich.
          </p>
          <p className="mt-2">
            Grundlage: Art. 5 lit. e revDSG (Speicherungsbegrenzung).
          </p>
        </Section>

        <Section icon={Mail} title="E-Mail-Versand">
          <p>
            Abgeschlossene Protokolle werden als PDF an die offizielle Dienst-E-Mail des
            protokollierenden Beamten gesendet. Die E-Mail-Übermittlung erfolgt verschlüsselt
            (TLS). Es werden keine Protokolldaten an Dritte weitergegeben.
          </p>
        </Section>

        <Section icon={ShieldCheck} title="Technische Sicherheitsmassnahmen">
          <ul className="list-disc list-inside space-y-1 mt-2">
            <li>AES-256 Verschlüsselung der Daten im Ruhezustand</li>
            <li>TLS 1.3 bei der Datenübertragung</li>
            <li>Row Level Security (RLS): jeder Beamte sieht nur eigene Protokolle</li>
            <li>Zwei-Faktor-Authentifizierung (TOTP) verfügbar</li>
            <li>Automatische Sitzungsabmeldung nach 10 Minuten Inaktivität</li>
            <li>OCR-Verarbeitung ausschliesslich auf dem Gerät – kein Bild verlässt das Gerät</li>
          </ul>
        </Section>

        <Section icon={FileText} title="Audit-Log">
          <p>
            Zur Nachvollziehbarkeit wird ein Audit-Log geführt, der festhält, welcher Beamte
            wann ein Protokoll erstellt oder versendet hat. Der Audit-Log enthält
            <strong> keine Personalien</strong> der kontrollierten Person.
          </p>
        </Section>

        <div className="card p-4 bg-slate-50 dark:bg-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Diese Datenschutzerklärung entspricht den Anforderungen des revidierten
            Bundesgesetzes über den Datenschutz (revDSG), in Kraft seit 1. September 2023.
            Stand: {new Date().toLocaleDateString('de-CH')}
          </p>
        </div>
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4 text-police-600 dark:text-police-400" />
        <h2 className="font-bold text-slate-800 dark:text-slate-100">{title}</h2>
      </div>
      <div className="pl-6">{children}</div>
    </div>
  );
}
