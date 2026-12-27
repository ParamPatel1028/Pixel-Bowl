export const FIRST = `Marcus Jalen Tyrell Devon Caleb Mason Andre Trent Isaiah Xavier Dante Cole Brock Tyson Malik Jordan Eli Micah Reggie Darius Kendall Lamont Travis Wes Zane Quentin Rashad Corey Damon Ellis Felix Grant Hector Ivan Jace Khalil Leon Miles Nate Omar Preston Quincy Roman Silas Theo Ulysses Vance Warren Xander York Zeke Amari Bryce Carter Deshawn Emmett Flynn Garrett Hollis Ignacio Javon Keon Luther Maddox Nico Otis Pierce Ramon Shane Terrell Victor Wade Alonzo Booker Cedric Donovan Everett Franco Gideon Harlan Jerome Kellen Lorenzo Monte Nolan Orlando Percy Rocco Sterling Tobias Vernon Wyatt Kai Tavon Beau Dallas Rhett Sione Tui Malachi Ezra Joaquin Bo Clay Dax`.split(' ');
export const LAST = `Whitfield Barrow Castillo Okafor Delgado Hargrove Boone Mercer Tillman Vance Sutter Kincaid Rollins Ashford Banks Crowder Dupree Eastman Fontaine Gaines Holloway Ingram Jessup Knox Lattimore Mayfair Nesbitt Overton Pruitt Quarles Redmond Stokes Thibault Underhill Vickers Wainwright Yancey Zeller Abara Bellamy Cobb Dorsey Ellison Farrow Greer Hightower Ivory Judd Kellerman Langston Moultrie Newsome Osborne Pickett Rainey Sandoval Talbert Upshaw Valentine Wickham Youngblood Adeyemi Blackwood Carmichael Drummond Embry Fairchild Gallo Hendrix Isley Jarrett Kaplan Lockhart Mathis Norwood Oakes Pennington Rutledge Shepherd Tate Voss Winslow Tuiasosopo Faleolo Mata'afa Ruiz Navarro Ortega Lindqvist Novak Petrov Kowalski Brandt Fischer Moreau Beaumont Laurent Achebe Mensah Diallo Trask Burdette Cutler Hale Rook Steele Stone Frost Marsh Fields Rivers Brooks Woods`.split(' ');
export const COLLEGES = `Ridgemont,Lakeshore St,Tri-County,Northern Plains,Coastal Tech,Bayou A&M,Highland,Redwood St,Desert Valley,Old Dominion Tech,Great Lakes,Magnolia St,Cumberland,Iron Range,Palmetto St,Big Sky Tech,Harbor College,Prairie View St`.split(',');
// abbr, city, nickname, primary, secondary, scheme(off), scheme(def). Listed by division (4 each).
const T = (abbr, city, name, c1, c2, off, def) => ({ abbr, city, name, c1, c2, off, def });
export const CONFS = ['ATLANTIC', 'PACIFIC'];
export const DIVS = ['NORTH', 'EAST', 'SOUTH', 'CENTRAL'];
export const TEAMS = [
  T('BOS', 'BOSTON', 'CLIPPERS', '#1d3f8f', '#e8e4d0', 'west', 'zone'),
  T('NYK', 'NEW YORK', 'KNIGHTS', '#5b2a86', '#c9ced6', 'balanced', 'press'),
  T('PHI', 'PHILADELPHIA', 'FOUNDERS', '#0f6b4f', '#e9c94a', 'power', 'blitz'),
  T('BUF', 'BUFFALO', 'BLIZZARD', '#2f74d0', '#d8433b', 'vertical', 'zone'),
  T('WAS', 'WASHINGTON', 'SENTINELS', '#8c1f2d', '#f0c23c', 'balanced', 'base'),
  T('BAL', 'BALTIMORE', 'ANCHORS', '#2b2f58', '#d98b2b', 'option', 'blitz'),
  T('PIT', 'PITTSBURGH', 'FORGE', '#33363d', '#f2b01e', 'power', 'press'),
  T('CLE', 'CLEVELAND', 'HOUNDS', '#6e3b1e', '#ff8a2b', 'power', 'base'),
  T('MIA', 'MIAMI', 'VIPERS', '#0a9ba6', '#ff8c5a', 'vertical', 'press'),
  T('ATL', 'ATLANTA', 'FIREBIRDS', '#c22a2a', '#26262b', 'spread', 'zone'),
  T('TAM', 'TAMPA BAY', 'KRAKENS', '#127a74', '#b9e04a', 'west', 'zone'),
  T('CLT', 'CHARLOTTE', 'MONARCHS', '#1a8cc4', '#20232b', 'balanced', 'base'),
  T('NSH', 'NASHVILLE', 'OUTLAWS', '#23425f', '#e0503a', 'power', 'base'),
  T('NOL', 'NEW ORLEANS', 'BRASS', '#28252d', '#d9b45b', 'spread', 'blitz'),
  T('JAX', 'JACKSONVILLE', 'TIDES', '#0e5f73', '#f0d9a0', 'west', 'base'),
  T('IND', 'INDIANAPOLIS', 'RACERS', '#2450b8', '#ffffff', 'vertical', 'zone'),
  T('CHI', 'CHICAGO', 'BLAZE', '#1c2742', '#f06a26', 'power', 'zone'),
  T('DET', 'DETROIT', 'MOTORS', '#2c83c9', '#b7bdc7', 'balanced', 'blitz'),
  T('MIL', 'MILWAUKEE', 'LUMBERJACKS', '#1f5a34', '#e8d9a8', 'power', 'base'),
  T('MIN', 'MINNEAPOLIS', 'FROST', '#4c3a94', '#8fd8f0', 'spread', 'zone'),
  T('KCT', 'KANSAS CITY', 'TWISTERS', '#d02f3a', '#ffd34d', 'spread', 'blitz'),
  T('STL', 'ST. LOUIS', 'ARCHERS', '#294a9c', '#e6b84a', 'vertical', 'press'),
  T('DEN', 'DENVER', 'YETIS', '#e06a1e', '#1f3a68', 'west', 'press'),
  T('OMA', 'OMAHA', 'BISON', '#7a2f22', '#f3ead2', 'option', 'base'),
  T('DAL', 'DALLAS', 'WRANGLERS', '#26477a', '#c2c9d2', 'balanced', 'zone'),
  T('HOU', 'HOUSTON', 'ROCKETEERS', '#16274d', '#d63a42', 'spread', 'blitz'),
  T('SAT', 'SAN ANTONIO', 'SCORPIONS', '#24262b', '#b9c2c9', 'option', 'press'),
  T('AUS', 'AUSTIN', 'BATS', '#6b2fa0', '#ffb03b', 'vertical', 'blitz'),
  T('SEA', 'SEATTLE', 'ORCAS', '#173450', '#5fd06a', 'balanced', 'press'),
  T('SFQ', 'SAN FRANCISCO', 'QUAKES', '#b3262f', '#d9b777', 'west', 'base'),
  T('LAS', 'LOS ANGELES', 'STARS', '#2060d0', '#ffcf33', 'vertical', 'zone'),
  T('LVJ', 'LAS VEGAS', 'JOKERS', '#1f1f24', '#38c172', 'spread', 'blitz'),
];
export const PALETTE = ['#c22a2a', '#e0503a', '#e06a1e', '#f2b01e', '#ffd34d', '#6fae2f', '#1f7a3f', '#0f6b4f', '#0a9ba6', '#2f9fe0', '#2450b8', '#16274d', '#5b2a86', '#9b3fb5', '#d64a8a', '#8c1f2d', '#6e3b1e', '#26262b', '#6b7280', '#b7bdc7', '#e8d9a8', '#ffffff'];
export const TROPHY = 'IRON CROWN';
