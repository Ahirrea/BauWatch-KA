# Datenqualitäts-Report

_Automatisch beim Daten-Build erzeugt. Stand: 20.12.2026, 05:37._

## Pipeline
- Rohdaten: **632** Features
- nach Gemeinde-Filter (Karlsruhe): **290**
- nach Deduplizierung (Vorgangsnummer): **129** Vorgänge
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
  - „mit Verkehrsbehinderung" (77×) → teil
  - „mit Vollsperrung" (27×) → voll
  - „keine Verkehrsbehinderung" (14×) → gering
  - „mit Sperrung in eine Fahrtrichtung" (11×) → teil

## Geometrie & Identität
- **Koordinaten außerhalb des Karlsruher Rahmens:** keine

- **Vorgänge ohne Vorgangsnummer (Dedup-Fallback):** keine

- **Vorgänge mit Fläche (properties.area):** 129 von 129

- **Vorgänge ohne Fläche (nur Punkt-Geometrie):** keine
