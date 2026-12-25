# Datenqualitäts-Report

_Automatisch beim Daten-Build erzeugt. Stand: 25.12.2026, 01:13._

## Pipeline
- Rohdaten: **576** Features
- nach Gemeinde-Filter (Karlsruhe): **260**
- nach Deduplizierung (Vorgangsnummer): **114** Vorgänge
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
  - „mit Verkehrsbehinderung" (69×) → teil
  - „mit Vollsperrung" (23×) → voll
  - „keine Verkehrsbehinderung" (15×) → gering
  - „mit Sperrung in eine Fahrtrichtung" (7×) → teil

## Geometrie & Identität
- **Koordinaten außerhalb des Karlsruher Rahmens:** keine

- **Vorgänge ohne Vorgangsnummer (Dedup-Fallback):** keine

- **Vorgänge mit Fläche (properties.area):** 114 von 114

- **Vorgänge ohne Fläche (nur Punkt-Geometrie):** keine
