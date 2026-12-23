// ===== Language switch EN / DE (ES6 module) =====
// The page is written in English. In German mode every visible text node and the
// tooltip / label attributes are translated in place from a dictionary, dynamic
// texts by pattern rules, and dates and numbers get German formats.
// Switching back restores the English originals. Unknown strings stay English.

// 'bl_lang' was written on every visit (always 'en' before the browser decided), so it says nothing
// about a real choice; only clicks on the switch are stored, under a new key.
const LANG_KEY = 'bl_lang_choice';
const ATTRS = ['data-tooltip', 'title', 'aria-label', 'placeholder'];

// ---------- exact strings (trimmed, whitespace collapsed) ----------
const DICT = {
  // header, hero
  'Emission': 'Emission',
  'Market': 'Markt',
  'Subnets': 'Subnets',
  'Network data': 'Netzwerkdaten',
  'Whitepaper': 'Whitepaper',
  'The incentive layer, live': 'Der Incentive-Layer, live',
  'Independent project, not affiliated with Opentensor. Price, next halving, subnet rankings, validators and supply in one view. Data may be delayed (free-tier APIs). Not financial advice.': 'Unabhängiges Projekt, nicht mit Opentensor verbunden. Kurs, nächstes Halving, Subnet-Rangliste, Validatoren und Angebot in einer Ansicht. Daten können verzögert sein (kostenlose Schnittstellen). Keine Anlageberatung.',
  'TAO price': 'TAO-Kurs',
  'Next halving': 'Nächstes Halving',
  'Market cap': 'Marktkapitalisierung',
  'Validators': 'Validatoren',
  'Last halving called to the minute': 'Letztes Halving auf die Minute vorhergesagt',
  'Dec 15, 2025, 13:31 UTC. Published in advance.': '15. Dez. 2025, 13:31 UTC. Vorab veröffentlicht.',
  'Proof': 'Beweis',
  'Reddit: prediction': 'Reddit: Vorhersage',
  'Reddit: result': 'Reddit: Ergebnis',
  'Node size = share of daily emission, orange = above 5%. The orange ring around τ is the way to the next halving.':
    'Knotengröße = Anteil an der täglichen Emission, orange = über 5 %. Der orange Ring um τ zeigt den Weg zum nächsten Halving.',
  'Follow the emission': 'Folge der Emission',
  'emitted per day': 'pro Tag ausgegeben',
  // price chart
  'TAO Price History': 'TAO-Kursverlauf',
  'Max': 'Max',
  'Candle': 'Kerzen',
  'Vol': 'Vol',
  'ATL:': 'Tief:',
  'ATH:': 'Hoch:',
  '| ATH:': '| Hoch:',
  // market conditions
  'Market Conditions (short term)': 'Marktlage (kurzfristig)',
  'Experimental': 'Experimentell',
  'Signal': 'Signal',
  'Stable': 'Stabil',
  'Bullish': 'Bullisch',
  'Bearish': 'Bärisch',
  'Strong Bullish': 'Stark bullisch',
  'Neutral': 'Neutral',
  'Caution': 'Vorsicht',
  'Watch': 'Beobachten',
  'Volume 24h': 'Volumen 24h',
  'Price 24h': 'Kurs 24h',
  'Trend (3d/7d)': 'Trend (3T/7T)',
  'TAO Price (USD)': 'TAO-Kurs (USD)', 'TAO Price (EUR)': 'TAO-Kurs (EUR)',
  '1D': '1T', '3D': '3T', '7D': '7T', '30D': '30T', '60D': '60T', '90D': '90T', '1Y': '1J',
  'Result, posted after the halving': 'Ergebnis, nach dem Halving veröffentlicht',
  'Last 3 readings:': 'Letzte 3 Werte:', 'Last 10 readings:': 'Letzte 10 Werte:',
  'Volume Moving Averages': 'Gleitende Volumen-Durchschnitte',
  'Divergence?': 'Divergenz?',
  'Fear in uptrend': 'Angst im Aufwärtstrend',
  'Greed in downtrend': 'Gier im Abwärtstrend',
  'Disconnect?': 'Entkopplung?',
  'Overheating?': 'Überhitzung?',
  'Max optimism': 'Maximaler Optimismus',
  'Euphoria?': 'Euphorie?',
  'High optimism': 'Hoher Optimismus',
  'Capitulation?': 'Kapitulation?',
  'Max selling pressure': 'Maximaler Verkaufsdruck',
  'Panic?': 'Panik?',
  'Selling pressure': 'Verkaufsdruck',
  'Correction?': 'Korrektur?',
  'High sentiment': 'Hohe Stimmung',
  'Extreme fear?': 'Extreme Angst?',
  'Low sentiment': 'Schwache Stimmung',
  'Weekend — typically lower activity': 'Wochenende – meist weniger Aktivität',
  // vitals
  'SUBNETS': 'SUBNETS',
  'VALIDATORS': 'VALIDATOREN',
  'CIRC SUPPLY': 'UMLAUF',
  'ISSUED TOKENS': 'AUSGEGEBEN',
  'MARKET CAP': 'MARKTKAP.',
  'FDV': 'FDV',
  'AVG. EMISSION / DAY': 'Ø EMISSION / TAG',
  'AVG. STAKING APR': 'Ø STAKING-RENDITE',
  'BLOCK HEIGHT': 'BLOCKHÖHE',
  'BLOCK TIME': 'BLOCKZEIT',
  'NEURONS': 'NEURONEN',
  'API': 'API',
  // subnet league
  'Emissions': 'Emission',
  'Market Cap': 'Marktkap.',
  'Hybrid': 'Hybrid',
  'Rank': 'Rang',
  'Share': 'Anteil',
  'Daily': 'Täglich',
  'Alpha': 'Alpha',
  'Pool': 'Pool',
  'MCap': 'Marktkap.',
  'CHAMPION': 'SPITZENREITER',
  'SECOND PLACE': 'PLATZ ZWEI',
  'THIRD PLACE': 'PLATZ DREI',
  'CHALLENGERS': 'HERAUSFORDERER',
  'CONTENDERS': 'VERFOLGER',
  'No emission at the moment': 'Zurzeit keine Emission',
  'Overview': 'Überblick',
  'Network vitals': 'Netzwerk-Kennzahlen',
  'Disclaimer & Data Sources': 'Haftungsausschluss & Datenquellen',
  'Open all': 'Alle öffnen',
  'Close all': 'Alle schließen',
  // talent scouting
  'Talent Scouting': 'Talentsuche',
  'TOP PROSPECT': 'TOP-TALENT',
  'Unlock full talent scouting': 'Volle Talentsuche freischalten',
  '[jk, just click → this is open source]': '[Spaß, einfach klicken → das ist Open Source]',
  'HOT PROSPECTS': 'HEISSE TALENTE',
  'PROSPECTS': 'TALENTE',
  'FALLEN ANGELS': 'GEFALLENE ENGEL',
  // alpha pressure
  'Alpha Pressure': 'Alpha-Druck',
  'All': 'Alle',
  'Favorites': 'Favoriten',
  'Selling': 'Verkauf',
  'Buying': 'Kauf',
  'Owner sales': 'Owner-Verkäufe',
  'Pressure': 'Druck',
  'Owner': 'Owner',
  'Trend': 'Trend',
  '─── Most buying ───': '─── Stärkste Käufe ───',
  'No notable owner sales.': 'Keine auffälligen Owner-Verkäufe.',
  'High share': 'Hoher Anteil',
  'Medium share': 'Mittlerer Anteil',
  'Low share': 'Kleiner Anteil',
  'Very low share': 'Sehr kleiner Anteil',
  'Warning': 'Warnung',
  'Partial': 'Teilweise',
  // validators, wallets
  'Network Titans by Stake': 'Netzwerk-Titanen nach Stake',
  'Validator': 'Validator',
  'Stake': 'Stake',
  'Dom %': 'Anteil %',
  'Noms': 'Nominatoren',
  'NEW': 'NEU',
  'TAO Whales by Balance': 'TAO-Wale nach Guthaben',
  'Wallet': 'Wallet',
  'Balance': 'Guthaben',
  'Staked': 'Gestakt',
  // developer activity
  'Developer Activity': 'Entwickleraktivität',
  'Active Devs': 'Aktive Entwickler',
  '(30 days)': '(30 Tage)',
  'Commits': 'Commits',
  'Contributors': 'Mitwirkende',
  '(all time)': '(gesamt)',
  'By Repository (30d)': 'Nach Repository (30 T)',
  // distribution
  'TAO Distribution': 'TAO-Verteilung',
  'Percentile Thresholds': 'Perzentil-Schwellen',
  'Wallet Brackets': 'Wallet-Klassen',
  'Inspired by': 'Inspiriert von',
  // decentralization
  'Dreier TAO Score (Network Decentralization)': 'Dreier-TAO-Score (Dezentralisierung des Netzwerks)',
  'Good': 'Gut',
  'Moderate': 'Mittel',
  'Low': 'Niedrig',
  'High': 'Hoch',
  'Healthy': 'Gesund',
  'Rising': 'Steigend',
  'Struggling': 'Schwach',
  'Critical': 'Kritisch',
  'Good distribution with room for improvement': 'Gute Verteilung mit Luft nach oben',
  'Moderate concentration - validator stake is highly centralized': 'Mittlere Konzentration – der Validatoren-Stake ist stark zentralisiert',
  'Concerning concentration - few entities control majority': 'Bedenkliche Konzentration – wenige kontrollieren die Mehrheit',
  'High centralization risk - immediate attention needed': 'Hohes Zentralisierungsrisiko – dringend beobachten',
  'Wallets (30%)': 'Wallets (30 %)',
  'Validators (30%)': 'Validatoren (30 %)',
  'Subnets (40%)': 'Subnets (40 %)',
  'no emission': 'ohne Emission',
  'Estimated at the current emission': 'Geschätzt mit der heutigen Emission',
  'The curve starts on 28 November 2026. The emission data stored before that day was unusable, so the values up to then are left out.': 'Die Kurve beginnt am 28. November 2026. Die davor gespeicherten Emissionsdaten waren unbrauchbar, deshalb fehlen die Werte bis dahin.',
  'Score History (30 days)': 'Verlauf (30 Tage)',
  'Score History (7 days)': 'Verlauf (7 Tage)',
  'Wallets': 'Wallets',
  'Whales (>10k τ)': 'Wale (>10k τ)',
  'Whale %': 'Wal-Anteil',
  'Top 1% Threshold': 'Schwelle Top 1 %',
  'Total Wallets': 'Wallets gesamt',
  'Nakamoto Coefficient': 'Nakamoto-Koeffizient',
  'Gini Index': 'Gini-Index',
  'Total Validators': 'Validatoren gesamt',
  'HHI Index': 'HHI-Index',
  'Top 5 Concentration': 'Konzentration Top 5',
  'Total Subnets': 'Subnets gesamt',
  'Dreier TAO Score 2.0': 'Dreier-TAO-Score 2.0',
  'The race of the subnets': 'Das Rennen der Subnets',
  'Watch who led when': 'Wer lag wann vorn?',
  'The next halving': 'Das nächste Halving',
  'The date, all steps, the method': 'Termin, alle Stufen, Rechenweg',
  'Every subnet': 'Alle Subnets',
  'A profile with history for each': 'Zu jedem ein Profil mit Verlauf',
  'More pages': 'Weitere Seiten',
  'Technical': 'Technisch',
  'Economic': 'Wirtschaftlich',
  'Combined': 'Kombiniert',
  'Technical (Control)': 'Technisch (Kontrolle)',
  'Exchanges in top wallets': 'Börsen in den Top-Wallets',
  'Validator Top10': 'Validatoren Top 10',
  'Economic (Ownership)': 'Wirtschaftlich (Eigentum)',
  'Validator stake Gini': 'Gini der Validator-Stakes',
  'Stake Spread': 'Stake-Streuung',
  // fear & greed, map, tensor law, learn
  'Fear & Greed Index': 'Angst-&-Gier-Index',
  'FEAR': 'ANGST',
  'EXTREME FEAR': 'EXTREME ANGST',
  'GREED': 'GIER',
  'EXTREME GREED': 'EXTREME GIER',
  'NEUTRAL': 'NEUTRAL',
  'Extreme fear': 'Extreme Angst',
  'Extreme Fear': 'Extreme Angst',
  'Fear': 'Angst',
  'Greed': 'Gier',
  'Extreme Greed': 'Extreme Gier',
  'Miner Map': 'Miner-Karte',
  'Open Map': 'Karte öffnen',
  'Map preview image from learnbittensor.org': 'Kartenvorschau von learnbittensor.org',
  'TAO Tensor Law — Price Model': 'TAO Tensor Law – Preismodell',
  '▶ Load interactive model': '▶ Interaktives Modell laden',
  'Embeds taotensorlaw.com. Only after your click is a connection to that site made and your IP address transmitted.':
    'Bindet taotensorlaw.com ein. Erst nach deinem Klick wird eine Verbindung zu dieser Seite aufgebaut und deine IP-Adresse übertragen.',
  'Tap to open full view': 'Tippen für Vollansicht',
  'Embedding is unavailable — open model in a new tab': 'Einbetten nicht möglich – Modell in neuem Tab öffnen',
  'Open TAO Tensor Law': 'TAO Tensor Law öffnen',
  'Close': 'Schließen',
  'Wanna learn more about Bittensor?': 'Mehr über Bittensor lernen?',
  '> Your journey begins here...': '> Deine Reise beginnt hier …',
  '> dive deep with the documentary': '> tauch ein mit dem Dokumentarfilm',
  '▶ Load video from YouTube': '▶ Video von YouTube laden',
  'Course': 'Kurs',
  'Network Dec Score': 'Netzwerk-Score',
  'Wallet Score': 'Wallet-Score',
  'Validator Score': 'Validator-Score',
  'Subnet Score': 'Subnet-Score',
  'Dreier TAO Score': 'Dreier-TAO-Score',
  'Dreier TAO Score 2.0': 'Dreier-TAO-Score 2.0',
  'Hybrid Score': 'Hybrid-Score',
  'TDS (Technical)': 'TDS (technisch)',
  'EDS (Economic)': 'EDS (wirtschaftlich)',
  'Volume': 'Volumen',
  'TAO Price (USD)': 'TAO-Kurs (USD)',
  'Documentary': 'Dokumentarfilm',
  'Now': 'Jetzt',
  'Yesterday': 'Gestern',
  'Week': 'Woche',
  'Month': 'Monat',
  'The Incentive Layer – Bittensor Documentary.': 'The Incentive Layer – Dokumentarfilm über Bittensor.',
  'Only after your click is a connection to YouTube (Google) made and your IP address transmitted.':
    'Erst nach deinem Klick wird eine Verbindung zu YouTube (Google) aufgebaut und deine IP-Adresse übertragen.',
  // disclaimer
  'Disclaimer & Data Sources': 'Haftungsausschluss & Datenquellen',
  'Network Data': 'Netzwerkdaten',
  'Official Site': 'Offizielle Seite',
  'Price & Supply': 'Kurs & Menge',
  'F&G & Market Data': 'Angst & Gier, Marktdaten',
  'wTAO DEX Data': 'wTAO-DEX-Daten',
  'Price Data': 'Kursdaten',
  'Source Code': 'Quellcode',
  'GitHub Repository': 'GitHub-Repository',
  'About': 'Über',
  'This dashboard is an unofficial, community-run project for informational purposes only and is not affiliated with, endorsed by, or certified by the Opentensor Foundation.':
    'Dieses Dashboard ist ein inoffizielles Community-Projekt, nur zur Information. Es steht in keiner Verbindung zur Opentensor Foundation und wird von ihr weder unterstützt noch zertifiziert.',
  "Network values are read from the Bittensor blockchain (/api/network). Price and supply come from third-party providers (Taostats, with CoinGecko as backup). Data may be delayed or limited by third-party rate limits or network conditions and should not be relied on for real-time trading.":
    'Netzwerkwerte kommen direkt aus der Bittensor-Blockchain (/api/network), Kurs und Umlaufmenge von Drittanbietern (Taostats, als Ersatz CoinGecko). Daten können verzögert oder durch Limits der Anbieter eingeschränkt sein und taugen nicht für Echtzeit-Handel.',
  'Fear & Greed Index and global market metrics are sourced from CoinMarketCap. wTAO DEX trading data (Uniswap, etc.) is provided by DexScreener. When the stored price is older than 15 minutes, the price comes from the wTAO/USDC pool on Uniswap, read from the Ethereum blockchain.':
    'Angst-&-Gier-Index und globale Marktdaten stammen von CoinMarketCap. wTAO-Handelsdaten von DEXen (Uniswap u. a.) liefert DexScreener. Ist der gespeicherte Kurs älter als 15 Minuten, kommt der Kurs aus dem wTAO/USDC-Pool auf Uniswap, gelesen von der Ethereum-Blockchain.',
  'This site is not financial, legal, or investment advice. Always verify critical information using authoritative sources and consult a professional before acting on any information found here.':
    'Diese Seite ist keine Finanz-, Rechts- oder Anlageberatung. Prüfe wichtige Angaben immer bei verlässlichen Quellen und frag eine Fachperson, bevor du danach handelst.',
  'All data is provided "as-is" without warranty of any kind; the authors disclaim any liability for losses arising from use of this site.':
    'Alle Daten ohne Gewähr. Die Autoren haften nicht für Verluste aus der Nutzung dieser Seite.',
  'The site is delivered by Cloudflare for security and speed. It does not collect or store personal data unless you explicitly provide it.':
    'Die Seite wird für Sicherheit und Geschwindigkeit über Cloudflare ausgeliefert. Persönliche Daten werden weder erhoben noch gespeichert, außer du gibst sie ausdrücklich an.',
  '“Bittensor”, “TAO” and other asset names are trademarks of their respective owners and are used here for identification only.':
    '„Bittensor“, „TAO“ und andere Namen sind Marken ihrer Inhaber und dienen hier nur der Kennzeichnung.',
  'This product uses the Bittensor SDK, Taostats, CoinGecko, CoinMarketCap and DexScreener APIs and the euro reference rates of the European Central Bank and is not endorsed, certified, or affiliated with those providers.':
    'Dieses Angebot nutzt die APIs von Bittensor SDK, Taostats, CoinGecko, CoinMarketCap und DexScreener sowie die Euro-Referenzkurse der Europäischen Zentralbank und steht in keiner Verbindung zu diesen Anbietern.',
  // about
  'What is this page?': 'Was ist diese Seite?',
  'bittensor-labs.com is a free, live dashboard for': 'bittensor-labs.com ist ein kostenloses Live-Dashboard für',
  ': a network where AI services compete and are paid in its own coin,': ': ein Netzwerk, in dem KI-Dienste miteinander konkurrieren und in einer eigenen Münze bezahlt werden,',
  'It shows the TAO price, how many coins exist, which': 'Es zeigt den TAO-Kurs, wie viele Münzen es gibt, welche',
  'subnets': 'Subnets',
  'earn the most, and when the next': 'am meisten verdienen und wann das nächste',
  'halving': 'Halving',
  'is due. It is made for anyone who wants to follow the network without reading blockchain data themselves.':
    'ansteht. Für alle, die das Netzwerk verfolgen wollen, ohne selbst Blockchain-Daten zu lesen.',
  'Not financial advice. Data may be delayed.': 'Keine Anlageberatung. Daten können verzögert sein.',
  'Related:': 'Verwandt:',
  "What's new": 'Was ist neu',
  'no account, no tracking': 'kein Konto, kein Tracking',
  'Feed (Atom)': 'Feed (Atom)',
  'blockchain and network decentralization': 'Dezentralisierung von Blockchains und Netzen',
  'live 3D Bitcoin blockchain': 'Bitcoin-Blockchain live in 3D',
  'A project by': 'Ein Projekt von',
  'Built on': 'Gebaut auf',
  'Dreier 360 Seal ↗': 'Dreier Labs 360 Siegel ↗',
  // attributes
  'Toggle sound on/off': 'Ton an/aus',
  'Toggle dark/light mode': 'Hell/Dunkel umschalten',
  'Toggle USD/EUR': 'USD/EUR umschalten',
  'Sections': 'Abschnitte',
  'Bittensor network map: the largest subnets by share of daily emission around the TAO core':
    'Netzwerkkarte von Bittensor: die größten Subnets nach Anteil an der täglichen Emission rund um den TAO-Kern',
  'Show prices in EUR': 'Kurse in Euro zeigen',
  'Compare TAO vs BTC': 'TAO mit BTC vergleichen',
  'Compare TAO vs ETH': 'TAO mit ETH vergleichen',
  'Compare TAO vs SOL': 'TAO mit SOL vergleichen',
  'Candlestick Chart (TAO only, not in Compare mode)': 'Kerzenchart (nur TAO, nicht im Vergleich)',
  'Volume Bars (TAO only, not in Compare mode)': 'Volumenbalken (nur TAO, nicht im Vergleich)',
  'Price History Chart': 'Kursverlauf',
  'Subnets table, scrolls sideways': 'Subnet-Tabelle, seitlich scrollbar',
  'New subnets table, scrolls sideways': 'Tabelle neuer Subnets, seitlich scrollbar',
  'Pressure table, scrolls sideways': 'Druck-Tabelle, seitlich scrollbar',
  'Validators table, scrolls sideways': 'Validatoren-Tabelle, seitlich scrollbar',
  'Wallets table, scrolls sideways': 'Wallet-Tabelle, seitlich scrollbar',
  'Former Top 10': 'Früher Top 10',
  'Search subnet...': 'Subnet suchen …',
  'Buying (≥0% - market absorbs emissions)': 'Kauf (≥0 % – der Markt nimmt die Emission auf)',
  'Selling (<0% - net selling beyond emissions)': 'Verkauf (<0 % – mehr Verkauf als Emission)',
  "Owner sell score: share of the owner's 18% emission sold, 90 days / 30 days": 'Owner-Verkaufswert: verkaufter Teil der 18 % Owner-Emission, 90 Tage / 30 Tage',
  'Add to favorites': 'Zu Favoriten',
  'Declining': 'Fallend',
  'Improving': 'Steigend',
  'Reversing': 'Kippt',
  'Distribution of miners; click to open the interactive map': 'Verteilung der Miner; Klick öffnet die interaktive Karte',
  'Open full view': 'Vollansicht öffnen',
  'TAO Tensor Law price model': 'TAO-Tensor-Law-Preismodell',
  'TAO Tensor Law embed': 'TAO Tensor Law eingebettet',
  'TAO: the coin of the Bittensor network': 'TAO: die Münze des Bittensor-Netzwerks',
  'Subnet: a sub-network of Bittensor that works on one specific task': 'Subnet: ein Teilnetz von Bittensor, das eine bestimmte Aufgabe erledigt',
  'Halving: the number of new coins paid out per block is cut in half': 'Halving: die Zahl neuer Münzen pro Block wird halbiert',
  'Related projects': 'Verwandte Projekte',
  'Dreier 360 Seal: current result on dreierlabs.com': 'Dreier Labs 360 Siegel: aktuelles Ergebnis auf dreierlabs.com',
  'Back to top': 'Nach oben',
  'Jump to section': 'Zu Abschnitt springen',
  'Jump to section...': 'Zu Abschnitt springen …',
  // tooltips (whole lines)
  'TAO price history.': 'TAO-Kursverlauf.',
  'Line chart: Taostats (15-minute points for 1D and 3D, hourly for 7D, daily beyond).': 'Linie: Taostats (15-Minuten-Werte für 1T und 3T, Stundenwerte für 7T, darüber Tageswerte).',
  'Candles and volume: Taostats. Volume is the trading volume of the last 24 hours in dollars.': 'Kerzen und Volumen: Taostats. Volumen ist das Handelsvolumen der letzten 24 Stunden in Dollar.',
  'EUR: show prices in euros (reference rate of the ECB).': 'EUR: Kurse in Euro zeigen (Referenzkurs der EZB).',
  'BTC / ETH / SOL: compare TAO with another coin, in % change (Coin Metrics).': 'BTC / ETH / SOL: TAO mit einer anderen Münze vergleichen, in % Veränderung (Coin Metrics).',
  'Candle and Vol work for TAO only, not in compare mode.': 'Kerzen und Volumen gibt es nur für TAO, nicht im Vergleich.',
  'Rankings, three views:': 'Rangliste, drei Ansichten:',
  '• Emissions: daily τ emission per subnet': '• Emission: tägliche τ-Emission je Subnet',
  "• Market cap: value of the subnet's alpha token": '• Marktkap.: Wert des Alpha-Tokens des Subnets',
  '• Hybrid: model-based outlook': '• Hybrid: Ausblick per Modell',
  'Arrows (▲▼): rank change over about 24 hours.': 'Pfeile (▲▼): Rangänderung über etwa 24 Stunden.',
  '7d: rank change over 7 days.': '7d: Rangänderung über 7 Tage.',
  'Gold or red row: strong move (2+ ranks in 7 days).': 'Goldene oder rote Zeile: starke Bewegung (2+ Ränge in 7 Tagen).',
  'Rising subnets outside the top 10.': 'Aufsteigende Subnets außerhalb der Top 10.',
  'Shown only if:': 'Nur angezeigt, wenn:',
  '• rank 11 or lower': '• Rang 11 oder niedriger',
  '• pool above 5K τ (real liquidity)': '• Pool über 5K τ (echte Liquidität)',
  'Owner filter: owners who sold more than 100% of their emission share in 90 days are left out. Above 70%, a mark (!) is shown.':
    'Owner-Filter: Owner, die in 90 Tagen mehr als 100 % ihres Emissionsanteils verkauft haben, fallen raus. Ab 70 % erscheint ein Hinweis (!).',
  'Subnets whose owner has scheduled a transfer are left out too.': 'Subnets, deren Owner eine Übertragung geplant hat, fallen ebenfalls raus.',
  'Share of the daily emission:': 'Anteil an der täglichen Emission:',
  '• green: 1.0% or more': '• grün: 1,0 % oder mehr',
  '• yellow: 0.5–1.0%': '• gelb: 0,5–1,0 %',
  '• orange: 0.2–0.5%': '• orange: 0,2–0,5 %',
  '• red: below 0.2%': '• rot: unter 0,2 %',
  '↗ ↘ share compared with 7 days ago.': '↗ ↘ Anteil im Vergleich zu vor 7 Tagen.',
  'The zones only sort by share. They are no advice to buy or sell.': 'Die Zonen ordnen nur nach Anteil. Sie sind kein Rat zum Kauf oder Verkauf.',
  "Alpha Pressure = net flow ÷ emission × 100, over 30 days, at today's emission.": 'Alpha-Druck = Nettozufluss ÷ Emission × 100, über 30 Tage, mit der heutigen Emission gerechnet.',
  'Positive: the market absorbs new tokens (buying).': 'Positiv: Der Markt nimmt neue Tokens auf (Kauf).',
  'Negative: more selling than new emission.': 'Negativ: mehr Verkauf als neue Emission.',
  "Owner: how much of the owner's 18% emission share was sold, over 90 and 30 days.": 'Owner: wie viel vom 18-%-Emissionsanteil des Owners verkauft wurde, über 90 und 30 Tage.',
  '• up to 30%: normal': '• bis 30 %: normal',
  '• up to 70%: moderate': '• bis 70 %: mittel',
  '• up to 100%: high': '• bis 100 %: hoch',
  '• above 100%: aggressive': '• über 100 %: aggressiv',
  'Trend: 7-day vs 30-day flow rate': 'Trend: Zufluss 7 Tage vs. 30 Tage',
  '↗ improving (7d above 30d × 1.2)': '↗ steigend (7T über 30T × 1,2)',
  '↘ declining (7d below 30d × 0.8)': '↘ fallend (7T unter 30T × 0,8)',
  '⟲ reversing (was positive, now negative)': '⟲ kippt (war positiv, jetzt negativ)',
  'blank: stable (within ±20%)': 'leer: stabil (innerhalb ±20 %)',
  'The 10 validators with the highest stake.': 'Die 10 Validatoren mit dem höchsten Stake.',
  'The 10 wallets with the highest total balance.': 'Die 10 Wallets mit dem höchsten Gesamtguthaben.',
  'GitHub activity in the opentensor repositories:': 'GitHub-Aktivität in den opentensor-Repositories:',
  'Updated every 6 hours. Source: GitHub API.': 'Alle 6 Stunden aktualisiert. Quelle: GitHub API.',
  'How much TAO you need to be in the top X% of wallets.': 'Wie viel TAO du brauchst, um zu den Top X % der Wallets zu gehören.',
  'The total number of wallets is assumed (about 200,000), so the limits are approximate.': 'Die Gesamtzahl der Wallets ist angenommen (rund 200.000), die Grenzen sind deshalb ungefähr.',
  'Average time between blocks.': 'Durchschnittliche Zeit zwischen Blöcken.',
  '• subtensor (blockchain; since July 2026 also the SDK)': '• subtensor (Blockchain; seit Juli 2026 auch das SDK)',
  '• bittensor (old SDK repository, archived in July 2026)': '• bittensor (altes SDK-Repository, im Juli 2026 archiviert)',
  'archived': 'archiviert',
  'Updated weekly. Source: Taostats.': 'Wöchentlich aktualisiert. Quelle: Taostats.',
  'Dreier TAO Score from three parts:': 'Dreier-TAO-Score aus drei Teilen:',
  '• wallets (30%)': '• Wallets (30 %)',
  '• validators (30%)': '• Validatoren (30 %)',
  '• subnets (40%)': '• Subnets (40 %)',
  'Nakamoto coefficient: the smallest number of entities that together control 51%.': 'Nakamoto-Koeffizient: die kleinste Zahl von Beteiligten, die zusammen 51 % kontrollieren.',
  'Higher score = more decentralized.': 'Höherer Score = dezentraler.',
  'Experimental model with two scores.': 'Experimentelles Modell mit zwei Werten.',
  'TDS (technical): who controls keys and validators. Higher = less custodial control.': 'TDS (technisch): Wer kontrolliert Schlüssel und Validatoren? Höher = weniger Verwahrer-Kontrolle.',
  'EDS (economic): who owns the tokens. Higher = broader ownership.': 'EDS (wirtschaftlich): Wem gehören die Tokens? Höher = breiter verteiltes Eigentum.',
  'Active subnets in the Bittensor network (the root network SN0 is not counted)': 'Aktive Subnets im Bittensor-Netzwerk (das Root-Netzwerk SN0 zählt nicht mit)',
  'Number of active validators securing the network': 'Zahl der aktiven Validatoren, die das Netzwerk sichern',
  'Current circulating supply of TAO tokens': 'Aktuell umlaufende TAO-Menge',
  'Percentage of maximum supply (21M TAO) that has been issued': 'Anteil der Höchstmenge (21 Mio. TAO), der bereits ausgegeben ist',
  'Market capitalization = price × circulating supply': 'Marktkapitalisierung = Kurs × Umlaufmenge',
  'Fully Diluted Valuation = price × max supply (21M TAO)': 'Voll verwässerte Bewertung = Kurs × Höchstmenge (21 Mio. TAO)',
  'Daily emission used for the halving forecast.': 'Tägliche Emission, mit der das Halving vorhergesagt wird.',
  'Current block height of the Bittensor blockchain': 'Aktuelle Blockhöhe der Bittensor-Blockchain',
  'Total number of neurons in the network': 'Zahl aller Neuronen im Netzwerk',
  'Price changes:': 'Kursänderungen:',
  'Status: normal': 'Status: normal'
};

// ---------- pattern rules for dynamic text (applied per line) ----------
const MONTHS = { Jan: 'Jan.', Feb: 'Feb.', Mar: 'März', Apr: 'Apr.', May: 'Mai', Jun: 'Juni', Jul: 'Juli', Aug: 'Aug.', Sep: 'Sep.', Oct: 'Okt.', Nov: 'Nov.', Dec: 'Dez.' };
const WORD = { high: 'hoch', medium: 'mittel', low: 'niedrig', Bullish: 'bullisch', Bearish: 'bärisch', Neutral: 'neutral', 'extreme fear': 'extreme Angst', 'Extreme Fear': 'extreme Angst', 'Extreme fear': 'extreme Angst', Fear: 'Angst', fear: 'Angst', Greed: 'Gier', greed: 'Gier', 'Extreme Greed': 'extreme Gier', 'extreme greed': 'extreme Gier' };
const w = (s) => WORD[s] ?? s;

const RULES = [
  [/^([\d,]+) subnets compete for ([\d,.]+) τ a day\.$/, (m, a, b) => `${a} Subnets konkurrieren um ${b} τ pro Tag.`],
  [/^One map of the Bittensor network: where emission flows, what TAO trades at, and how far the next halving is\.(?: The three largest subnets take (\d+)% of today’s emission\.)?$/,
    (m, p) => 'Eine Karte des Bittensor-Netzwerks: wohin die Emission fließt, was TAO kostet und wie weit das nächste Halving entfernt ist.' + (p ? ` Die drei größten Subnets bekommen ${p} % der heutigen Emission.` : '')],
  [/^The Bittensor network, live\.$/, () => 'Das Bittensor-Netzwerk, live.'],
  [/^Today’s split of ([\d,.]+) τ across ([\d,]+) subnets$/, (m, a, b) => `Heutige Aufteilung von ${a} τ auf ${b} Subnets`],
  [/^Today’s split of daily emission across all subnets$/, () => 'Heutige Aufteilung der Emission auf alle Subnets'],
  [/^(\d+) other subnets$/, (m, n) => `${n} weitere Subnets`],
  [/^(.+)M of (.+)M τ(?: · ~(.+))?$/, (m, a, b, c) => `${a} von ${b} Mio. τ${c ? ` · ~${c}` : ''}`],
  [/^(.+) of (.+) τ · ~(.+)$/, (m, a, b, c) => `${a} von ${b} τ · ~${c}`],
  [/^Last (3|10) readings: (.+)$/, (m, n, v) => `Letzte ${n} Werte: ${v}`],
  [/^Volume 24h:? (.+)$/, (m, v) => `Volumen 24h ${v}`],
  [/^([\d,]+) neurons$/, (m, n) => `${n} Neuronen`],
  [/^Last halving: (.+)\. We called it to the minute\.$/, (m, d) => `Letztes Halving: ${d}. Wir haben es auf die Minute vorhergesagt.`],
  [/^Updated: (\d+)h ago$/, (m, h) => `Aktualisiert: vor ${h} Std.`],
  [/^Updated: (\d+)m ago$/, (m, h) => `Aktualisiert: vor ${h} Min.`],
  [/^Updated: (.+)$/, (m, d) => `Aktualisiert: ${d}`],
  [/^Last updated: (.+)$/, (m, d) => `Zuletzt aktualisiert: ${d}`],
  [/^Source: (.+)$/, (m, s) => `Quelle: ${s}`],
  [/^Sources: (.+)$/, (m, s) => `Quellen: ${s}`],
  [/^Exact: (.+)$/, (m, s) => `Exakt: ${s}`],
  [/^Calculation: (.+)$/, (m, s) => `Berechnung: ${s}`],
  [/^Method: (.+)$/, (m, s) => `Methode: ${({ '30-day moving average': 'gleitender 30-Tage-Durchschnitt', '7-day moving average': 'gleitender 7-Tage-Durchschnitt', 'measured before the halving, then halved': 'vor dem Halving gemessen, dann halbiert' })[s] ?? s}`],
  [/^Phase: (.+)$/, (m, s) => `Phase: ${({ 'far from the halving (over 7 days)': 'weit vom Halving entfernt (über 7 Tage)', 'close to the halving (under 7 days)': 'kurz vor dem Halving (unter 7 Tage)', 'settling after the halving (first 7 days)': 'Einschwingen nach dem Halving (erste 7 Tage)', 'transition, close to the halving': 'Übergang, nah am Halving', 'transition, far from the halving': 'Übergang, weit vom Halving' })[s] ?? s}`],
  [/^Confidence: (\w+)$/, (m, c) => `Konfidenz: ${w(c)}`],
  [/^Confidence: (\w+) \((\d+) samples, ([\d.,]+)h data\)$/, (m, c, n, h) => `Konfidenz: ${w(c)} (${n} Messpunkte, ${h} h Daten)`],
  [/^Emission per day \((.+)\): (.+)$/, (m, a, b) => `Emission pro Tag (${({ '30-day average': '30-Tage-Durchschnitt', '7-day average': '7-Tage-Durchschnitt' })[a] ?? a}): ${b}`],
  [/^Market: (Bullish|Bearish|Neutral) \((.+) Vol\. MA 3d\/7d\)$/, (m, a, b) => `Markt: ${w(a)} (${b} Vol.-MA 3T/7T)`],
  [/^Sentiment: (.+) \((\d+)\)$/, (m, s, v) => `Stimmung: ${w(s)} (${v})`],
  [/^\(([\d.,]+%) turnover\)$/, (m, p) => `(${p} Umschlag)`],
  [/^Now: (\d+) \| Yesterday: (\d+) \| Week: (\d+) \| Month: (\d+)$/, (m, a, b, c, d) => `Jetzt: ${a} | Gestern: ${b} | Woche: ${c} | Monat: ${d}`],
  [/^Now: (.+) \| Yesterday: (.+) \| Week: (.+) \| Month: (.+)$/, (m, a, b, c, d) => `Jetzt: ${w(a)} | Gestern: ${w(b)} | Woche: ${w(c)} | Monat: ${w(d)}`],
  [/^Current: (.+)$/, (m, s) => `Aktuell: ${s}`],
  [/^Historical: (.+)$/, (m, s) => `Verlauf: ${s}`],
  [/^(\d+) commits$/, (m, n) => `${n} Commits`],
  [/^Largest ([\d,]+) wallets(?: of (about )?([\d,]+)( \(assumed\))?)?$/, (m, n, about, total, assumed) =>
    `Die ${n} größten Wallets` + (total ? ` von ${about ? 'rund ' : ''}${total}${assumed ? ' (angenommen)' : ''}` : '')],
  [/^No subnets matching (.+)$/, (m, q) => `Keine Subnets für ${q}`],
  [/^Owner sold (\d+)% of the 18% emission share \(90 days, estimated at today's emission\)$/, (m, n) => `Owner hat ${n} % des 18-%-Emissionsanteils verkauft (90 Tage, geschätzt mit der heutigen Emission)`],
  [/^▼ Show More \((\d+) total\)$/, (m, n) => `▼ Mehr anzeigen (${n} gesamt)`],
  [/^▲ Show Less$/, () => '▲ Weniger anzeigen'],
  [/^Was rank #(\d+)$/, (m, n) => `War Rang #${n}`],
  [/^(High|Medium|Low|Very low) share \((.+) points vs 7d ago\)$/, (m, a, b) => `${DICT[`${a} share`]} (${b} Punkte gegenüber vor 7 Tagen)`],
  [/^Auto-refresh in (\d+)s - Triple-click to pause$/, (m, n) => `Aktualisierung in ${n} s · Dreifachklick pausiert`],
  [/^Owner Sell Ratio:$/, () => 'Owner-Verkaufsquote:'],
  [/^To CEX: (.+)$/, (m, s) => `An Börsen: ${s}`],
  [/^Block: (.+)$/, (m, s) => `Block: ${s}`],
  [/^Target: (.+)$/, (m, s) => `Ziel: ${s}`],
  [/^Current: (.+s)$/, (m, s) => `Aktuell: ${s}`],
  [/^Deviation: (.+)$/, (m, s) => `Abweichung: ${s}`],
  [/^Average time between blocks \(last (\d+) blocks\)\.$/, (m, n) => `Durchschnittliche Zeit zwischen Blöcken (letzte ${n} Blöcke).`],
  [/^Stake-weighted average APR across top (\d+) validators\.$/, (m, n) => `Nach Stake gewichtete Durchschnittsrendite der Top-${n}-Validatoren.`],
  [/^Simple Avg: (.+)$/, (m, s) => `Einfacher Durchschnitt: ${s}`],
  [/^Range: (.+) to (.+)$/, (m, a, b) => `Spanne: ${a} bis ${b}`],
  [/^APR per validator: (.+)$/, (m, s) => `Rendite je Validator: ${s}`]
];

// ---------- German formats for dates and numbers ----------
function germanFormats(s) {
  // "Dec 7, 2026, 1:59 PM" / "Dec 7, 2026" / "~Dec 2030" / "4:13 PM"
  s = s.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})(?:, (\d{1,2}):(\d{2}) ?(AM|PM))?/g, (m, mo, d, y, h, mi, ap) => {
    let out = `${d}. ${MONTHS[mo]} ${y}`;
    if (h) out += `, ${to24(h, ap)}:${mi}`;
    return out;
  });
  s = s.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\b/g, (m, mo, y) => `${MONTHS[mo]} ${y}`);
  s = s.replace(/\b(\d{1,2}):(\d{2}) ?(AM|PM)\b/g, (m, h, mi, ap) => `${to24(h, ap)}:${mi}`);
  // 1,234.56 -> 1.234,56 ; 12.5 -> 12,5 (not version numbers like 0.9.3)
  s = s.replace(/(?<![\w.,]|Score )(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+)(?![\d]|\.\d|,\d)/g, n => n.replace(/,/g, '\u0000').replace(/\./g, ',').replace(/\u0000/g, '.'));
  // $1,92B -> $1,92 Mrd. (a German „Billion“ is a thousand times more)
  return s.replace(/(?<=\d)([BM])(?![\w-])\.?/g, (m, u) => (u === 'B' ? '\u00a0Mrd.' : '\u00a0Mio.'));
}
function to24(h, ap) {
  let x = Number(h) % 12;
  if (ap === 'PM') x += 12;
  return String(x).padStart(2, '0');
}

function translateLine(line) {
  const lead = line.match(/^\s*/)[0];
  const trail = line.match(/\s*$/)[0];
  const core = line.trim().replace(/\s+/g, ' ');
  if (!core) return line;
  if (Object.prototype.hasOwnProperty.call(DICT, core)) return lead + DICT[core] + trail;
  for (const [re, fn] of RULES) {
    const m = core.match(re);
    if (m) return lead + fn(...m) + trail;
  }
  return line;
}
export function translate(text) {
  if (text == null || !/[A-Za-z0-9]/.test(text)) return text;
  const out = text.includes('\n') ? text.split('\n').map(translateLine).join('\n') : translateLine(text);
  return germanFormats(out);
}

// ---------- charts (canvas text is not in the DOM) ----------
const MONTH_DE = { Jan: 'Jan.', Feb: 'Feb.', Mar: 'März', Apr: 'Apr.', May: 'Mai', Jun: 'Juni', Jul: 'Juli', Aug: 'Aug.', Sep: 'Sept.', Oct: 'Okt.', Nov: 'Nov.', Dec: 'Dez.' };
export function localizeChartLabel(label) {
  if (typeof label !== 'string' || !label) return label;
  let m = label.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}.${m[2]}.`;
  m = label.match(/^([A-Z][a-z]{2}) (\d{1,2})(?: (\d{2}:\d{2}))?$/);
  if (m && MONTH_DE[m[1]]) return `${m[2]}. ${MONTH_DE[m[1]]}${m[3] ? ' ' + m[3] : ''}`;
  m = label.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (m) return `${m[2]}.${m[1]}.`;
  m = label.match(/^([A-Z][a-z]{2}) '(\d{2})$/);
  if (m && MONTH_DE[m[1]]) return `${MONTH_DE[m[1]]} ${m[2]}`;
  return translate(label);
}
const chartPlugin = {
  id: 'blI18n',
  beforeUpdate(chart) {
    const de = lang === 'de';
    (chart.data?.datasets || []).forEach(ds => {
      if (ds._blEn === undefined) ds._blEn = ds.label;
      if (typeof ds._blEn === 'string') ds.label = de ? translate(ds._blEn) : ds._blEn;
    });
    const scales = chart.config?.options?.scales || {};
    Object.values(scales).forEach(sc => {
      if (!sc || typeof sc !== 'object') return;
      if (sc.title && typeof sc.title.text === 'string') {
        if (sc.title._blEn === undefined) sc.title._blEn = sc.title.text;
        sc.title.text = de ? translate(sc.title._blEn) : sc.title._blEn;
      }
      if (!sc._blWrapped) {
        const prev = sc.afterTickToLabelConversion;
        sc.afterTickToLabelConversion = scale => {
          if (typeof prev === 'function') prev(scale);
          if (lang !== 'de') return;
          scale.ticks.forEach(t => { t.label = Array.isArray(t.label) ? t.label.map(localizeChartLabel) : localizeChartLabel(t.label); });
        };
        sc._blWrapped = true;
      }
    });
  }
};
function registerChartI18n() {
  const C = window.Chart;
  if (!C || C._blI18n) return;
  try { C.register(chartPlugin); C._blI18n = true; } catch (e) { /* ignore */ }
}
function refreshCharts() {
  registerChartI18n();
  const C = window.Chart;
  if (!C || !C.instances) return;
  Object.values(C.instances).forEach(c => { try { c.update('none'); } catch (e) { /* ignore */ } });
}

// ---------- DOM application ----------
let lang = 'en';
const textOrig = new WeakMap();   // text node -> English original
const textSet = new WeakMap();    // text node -> German value we wrote
const attrOrig = new WeakMap();   // element -> { attr: English }
const attrSet = new WeakMap();    // element -> { attr: German }
let observer = null;
let busy = false;

function skipNode(n) {
  const p = n.parentElement;
  return !p || p.closest('script, style, noscript, code, .i18n-skip');
}
function doText(n) {
  if (skipNode(n)) return;
  const cur = n.textContent;
  if (textSet.get(n) === cur) return;          // our own write
  textOrig.set(n, cur);
  const de = translate(cur);
  textSet.set(n, de);
  if (de !== cur) n.textContent = de;
}
function doAttrs(el) {
  if (!el.getAttribute || el.closest('script, style, .i18n-skip')) return;
  let orig = attrOrig.get(el), set = attrSet.get(el);
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    if (set && set[a] === cur) continue;
    if (/<[a-z][\s\S]*>/i.test(cur)) continue;   // HTML tooltips stay as they are
    if (!orig) { orig = {}; attrOrig.set(el, orig); }
    if (!set) { set = {}; attrSet.set(el, set); }
    orig[a] = cur;
    const de = translate(cur);
    set[a] = de;
    if (de !== cur) el.setAttribute(a, de);
  }
}
function walk(root) {
  if (root.nodeType === 3) { doText(root); return; }
  if (root.nodeType !== 1) return;
  doAttrs(root);
  root.querySelectorAll('*').forEach(doAttrs);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode())) doText(n);
}
function restore() {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode())) {
    if (textOrig.has(n) && textSet.get(n) === n.textContent) n.textContent = textOrig.get(n);
    textSet.delete(n);
  }
  document.querySelectorAll('*').forEach(el => {
    const orig = attrOrig.get(el), set = attrSet.get(el);
    if (!orig) return;
    for (const a in orig) if (set && el.getAttribute(a) === set[a]) el.setAttribute(a, orig[a]);
    attrSet.delete(el);
  });
}
function startObserver() {
  if (observer) return;
  observer = new MutationObserver(muts => {
    if (lang !== 'de' || busy) return;
    busy = true;
    try {
      for (const m of muts) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doAttrs(m.target);
        else m.addedNodes.forEach(walk);
      }
    } finally { busy = false; }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

export function setLanguage(next, remember = true) {
  lang = next === 'de' ? 'de' : 'en';
  document.documentElement.lang = lang;
  if (remember) { try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ } }
  document.querySelectorAll('.cx-lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  busy = true;
  try {
    if (lang === 'de') walk(document.body); else restore();
  } finally { busy = false; }
  startObserver();
  refreshCharts();
}

function buildSwitch() {
  if (document.querySelector('.cx-lang')) return;
  const wrap = document.createElement('div');
  wrap.className = 'cx-lang i18n-skip';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Language / Sprache');
  [['en', 'EN', 'English'], ['de', 'DE', 'Deutsch']].forEach(([code, label, name]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.lang = code;
    b.textContent = label;
    b.title = name;
    b.setAttribute('lang', code);
    b.addEventListener('click', () => setLanguage(code));
    wrap.appendChild(b);
  });
  const anchor = document.getElementById('refresh-indicator') || document.getElementById('bgToggleBtn');
  if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(wrap, anchor);
}

/** 'de' if the browser lists German before English, otherwise 'en' (also for other languages). */
export function browserLanguage(nav = typeof navigator !== 'undefined' ? navigator : {}) {
  const list = (nav.languages && nav.languages.length ? nav.languages : [nav.language || '']).map(l => String(l).toLowerCase().slice(0, 2));
  const first = list.find(l => l === 'de' || l === 'en');
  return first === 'de' ? 'de' : 'en';
}

export function initI18n() {
  buildSwitch();
  // First visit: the browser's language (German if German comes before English, otherwise English).
  // Only a click on the switch is remembered, so the browser keeps deciding until someone chooses.
  let saved = null;
  try { saved = localStorage.getItem(LANG_KEY); } catch (e) { /* ignore */ }
  if (saved === 'de' || saved === 'en') setLanguage(saved);
  else setLanguage(browserLanguage(), false);
  registerChartI18n();
  window.addEventListener('load', registerChartI18n, { once: true });
}
