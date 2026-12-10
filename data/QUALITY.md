# Datenqualitäts-Report

_Automatisch beim Daten-Build erzeugt. Stand: 10.12.2026, 03:46._

## Pipeline
- Rohdaten: **858** Features
- nach Gemeinde-Filter (Karlsruhe): **428**
- nach Deduplizierung (Vorgangsnummer): **161** Vorgänge
- ohne verwertbare Geometrie übersprungen: **0**

## Leere Pflichtfelder
- **ohne Zeitraum-Beginn (von):** keine

- **ohne Zeitraum-Ende (bis):** keine

- **ohne Lage:** keine

- **ohne Verursacher:** keine

- **ohne Sperrung-Angabe:** keine

## Datumsauffälligkeiten
- **Ende vor Beginn:** keine

- **bereits abgelaufen (bis in der Vergangenheit, zum Build-Zeitpunkt):** keine

- **beginnt erst später (von in der Zukunft, zum Build-Zeitpunkt):** keine

## Kategorien & Sperrung
- **unbekannte art-Kategorien:** keine (alle als Klartext erkannt)

- **erkannte Sperrung-Werte → Ampel:**
  - „mit Verkehrsbehinderung" (100×) → teil
  - „mit Vollsperrung" (34×) → voll
  - „mit Sperrung in eine Fahrtrichtung" (14×) → teil
  - „keine Verkehrsbehinderung" (13×) → gering

## Geometrie & Identität
- **Koordinaten außerhalb des Karlsruher Rahmens:** keine

- **Vorgänge ohne Vorgangsnummer (Dedup-Fallback):** keine

- **Vorgänge mit Fläche (properties.area):** 161 von 161

- **Vorgänge ohne Fläche (nur Punkt-Geometrie):** keine
