# VrijMiBo Americano

Een Nederlandstalige webapp voor het organiseren van Americano-padeltoernooien. De app werkt zonder installatie of server: open `index.html` in een moderne browser.

## Functies

- Maak een toernooi met een naam en minimaal vier deelnemers.
- Speel maximaal 8 rondes; iedere ronde heeft een timer van 15 minuten.
- Deel per ronde spelers in op maximaal 4 banen standaard. Het maximum is per toernooi aanpasbaar; bij meer actieve deelnemers rusten spelers en rustbeurten worden zo gelijk mogelijk verdeeld. Deelnemers die de vorige ronde rustten krijgen geen nieuwe rustbeurt, tenzij dat nodig is.
- De indeling voorkomt opeenvolgende rondes met dezelfde partner, tenzij er geen alternatief is. Partners en tegenstanders worden verder zo veel mogelijk gevarieerd; dezelfde exacte wedstrijdindeling wordt pas herhaald nadat de andere mogelijke indelingen van die vier spelers zijn gebruikt.
- Voeg spelers later toe, meld spelers af voor volgende rondes of laat iemand één ronde overslaan. Nieuwe deelnemers en spelers die na afwezigheid terugkeren krijgen per gemiste periode één rustbeurt als startcredit.
- Annuleer de huidige ronde zolang de timer niet is gestart en er geen uitslagen zijn ingevoerd; daarna kan de indeling opnieuw worden gemaakt met de deelnemers die klaarstaan.
- Voer de ruwe wedstrijdscores in. De ranglijst toont gespeelde wedstrijden, overwinningen en punten.
- Normaliseer per wedstrijd de twee scores naar samen 32 punten. De puntenverhouding blijft gelijk; afronding zorgt ervoor dat de genormaliseerde scores samen altijd 32 zijn.
- Alleen de huidige ronde wordt als speel- en invoerscherm getoond. De uitslagen van alle 8 rondes staan daarna compact per deelnemer in een matrix; de kleur van een scorecel geeft de baan aan.
- Beheer toernooinaam en deelnemers op de aparte configuratiepagina via "Bewerken".
- Het formulier voor een nieuw toernooi verschijnt pas nadat alle 8 rondes zijn afgerond of het toernooi tussentijds is beëindigd via "Bewerken".
- Na afloop kun je de ranglijst en wedstrijdscores kopiëren en in een nieuw tabblad van de gedeelde Google Sheet plakken.
- Er is geen finaleronde.
- Een nieuw toernooi vervangt de huidige gegevens in deze browser; de oude uitslagen blijven staan totdat je het nieuwe toernooi start.

Een volgende ronde kan worden gemaakt zodra alle wedstrijden van de huidige ronde een uitslag hebben. Een gelijke stand telt niet als winst. Een wedstrijd met 0–0 kan niet worden opgeslagen.

## Gegevens en privacy

Het toernooi wordt alleen opgeslagen in de lokale browseropslag van het apparaat waarop je de app gebruikt. Er is geen account, server of automatische synchronisatie. Wis browsergegevens niet als je het toernooi wilt bewaren.
