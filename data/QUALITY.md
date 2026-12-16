# Datenqualitäts-Report

_Automatisch beim Daten-Build erzeugt. Stand: 16.12.2026, 23:58._

## Pipeline
- Rohdaten: **758** Features
- nach Gemeinde-Filter (Karlsruhe): **356**
- nach Deduplizierung (Vorgangsnummer): **156** Vorgänge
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
  - „mit Verkehrsbehinderung" (94×) → teil
  - „mit Vollsperrung" (35×) → voll
  - „mit Sperrung in eine Fahrtrichtung" (14×) → teil
  - „keine Verkehrsbehinderung" (13×) → gering

## Geometrie & Identität
- **Koordinaten außerhalb des Karlsruher Rahmens:** keine

- **Vorgänge ohne Vorgangsnummer (Dedup-Fallback):** keine

- **Vorgänge mit Fläche (properties.area):** 156 von 156

- **Vorgänge ohne Fläche (nur Punkt-Geometrie):** keine
