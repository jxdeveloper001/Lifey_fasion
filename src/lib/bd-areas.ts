// Bangladesh divisions / districts / upazilas — bundled at build time,
// NOT invented. Source: open dataset nuhil/bangladesh-geocode
// (https://github.com/nuhil/bangladesh-geocode — divisions.json,
// districts.json, upazilas.json; 8 divisions, 64 districts, 495
// upazilas, fetched 2026-12-17). That dataset lists only Dhaka
// district's 5 upazilas, so Dhaka additionally carries the Dhaka
// Metropolitan Police thana list (50 thanas) from
// https://en.wikipedia.org/wiki/Dhaka_Metropolitan_Police
// ("Thana list of Dhaka Metropolitan Police", fetched 2026-12-17),
// spellings as published there. Other metro cities use their real
// upazilas; the address form always accepts free text below thana level.

export interface BdDistrict {
  name: string;
  division: string;
  /** Real thanas / upazilas for this district. */
  areas: string[];
}

export const BD_DIVISIONS: string[] = ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"];

export const BD_DISTRICTS: BdDistrict[] = [
  { name: "Barguna", division: "Barishal", areas: ["Amtali", "Bamna", "Barguna Sadar", "Betagi", "Patharghata", "Taltali"] },
  { name: "Barishal", division: "Barishal", areas: ["Agailjhara", "Babuganj", "Bakerganj", "Banaripara", "Barishal Sadar (Kotwali)", "Gaurnadi", "Hijla", "Mehendiganj", "Muladi", "Ujirpur"] },
  { name: "Bhola", division: "Barishal", areas: ["Bhola Sadar", "Borhanuddin", "Charfasson", "Daulatkhan", "Lalmohan", "Monpura", "Tazumuddin"] },
  { name: "Jhalokati", division: "Barishal", areas: ["Jhalokathi Sadar", "Kanthalia", "Nalchhity", "Rajapur"] },
  { name: "Patuakhali", division: "Barishal", areas: ["Bauphal", "Dashmina", "Dumki", "Galachipa", "Kalapara", "Mirzaganj", "Patuakhali Sadar", "Rangabali"] },
  { name: "Pirojpur", division: "Barishal", areas: ["Bhandaria", "Indurkani", "Kawkhali", "Mathbaria", "Nazirpur", "Nesarabad (Swarupkathi)", "Pirojpur Sadar"] },
  { name: "Bandarban", division: "Chattogram", areas: ["Alikadam", "Bandarban Sadar", "Lama", "Naikkhongchhari", "Rowangchhari", "Ruma", "Thanchi"] },
  { name: "Brahmanbaria", division: "Chattogram", areas: ["Akhaura", "Ashuganj", "Banchharampur", "Bijoynagar", "Brahmanbaria Sadar", "Kasba", "Nabinagar", "Nasirnagar", "Sarail"] },
  { name: "Chandpur", division: "Chattogram", areas: ["Chandpur Sadar", "Faridganj", "Haimchar", "Hajiganj", "Kachua", "Matlab Dakkhin", "Matlab Uttar", "Shahrasti"] },
  { name: "Chattogram", division: "Chattogram", areas: ["Anwara", "Banshkhali", "Boalkhali", "Chandanaish", "Fatikchhari", "Hathazari", "Karnaphuli", "Lohagara", "Mirsarai", "Patiya", "Rangunia", "Raozan", "Sandwip", "Satkania", "Sitakunda"] },
  { name: "Cox's Bazar", division: "Chattogram", areas: ["Chakaria", "Coxs Bazar Sadar", "Eidgaon", "Kutubdia", "Maheshkhali", "Pekua", "Ramu", "Teknaf", "Ukhia"] },
  { name: "Cumilla", division: "Chattogram", areas: ["Adarsha Sadar", "Barura", "Brahmanpara", "Burichang", "Chandina", "Chauddagram", "Daudkandi", "Debidwar", "Homna", "Laksam", "Lalmai", "Manoharganj", "Meghna", "Muradnagar", "Nangalkot", "Sadar Dakkhin", "Titas"] },
  { name: "Feni", division: "Chattogram", areas: ["Chhagalnaiya", "Daganbhuiyan", "Feni Sadar", "Fulgazi", "Parashuram", "Sonagazi"] },
  { name: "Khagrachhari", division: "Chattogram", areas: ["Dighinala", "Guimara", "Khagrachhari Sadar", "Lakkhichhari", "Mahalchhari", "Manikchhari", "Matiranga", "Panchhari", "Ramgarh"] },
  { name: "Lakshmipur", division: "Chattogram", areas: ["Kamalnagar", "Lakshmipur Sadar", "Raipur", "Ramganj", "Ramgati"] },
  { name: "Noakhali", division: "Chattogram", areas: ["Begumganj", "Chatkhil", "Companiganj", "Hatiya", "Kabirhat", "Noakhali Sadar", "Senbag", "Sonaimuri", "Subarnachar"] },
  { name: "Rangamati", division: "Chattogram", areas: ["Baghaichhari", "Barkal", "Belaichhari", "Jurachhari", "Kaptai", "Kawkhali", "Langadu", "Naniarchar", "Rajasthali", "Rangamati Sadar"] },
  { name: "Dhaka", division: "Dhaka", areas: ["Adabor", "Airport", "Badda", "Banani", "Bangshal", "Bhashantek", "Cantonment", "Chackbazar", "Dakshin Khan", "Darus-Salam", "Demra", "Dhamrai", "Dhanmondi", "Dohar", "Gandaria", "Gulshan", "Hatirjheel", "Hazaribagh", "Jattrabari", "Kadamtoli", "Kafrul", "Kalabagan", "Kamrangirchar", "Keraniganj", "Khilgaon", "Khilkhet", "Kotwali", "Lalbagh", "Mirpur Model", "Mohammadpur", "Motijheel", "Mugda", "Nawabganj", "New Market", "Pallabi", "Paltan Model", "Ramna Model", "Rampura", "Rupnagar", "Sabujbag", "Savar", "Shah Ali", "Shahbag", "Shahjahanpur", "Sher e Bangla Nagar", "Shyampur", "Sutrapur", "Tejgaon", "Tejgaon Industrial", "Turag", "Uttar Khan", "Uttara East", "Uttara West", "Vatara", "Wari"] },
  { name: "Faridpur", division: "Dhaka", areas: ["Alfadanga", "Bhanga", "Boalmari", "Char Bhadrasan", "Faridpur Sadar", "Madhukhali", "Nagarkanda", "Sadarpur", "Saltha"] },
  { name: "Gazipur", division: "Dhaka", areas: ["Gazipur Sadar", "Kaliakair", "Kaliganj", "Kapasia", "Sreepur"] },
  { name: "Gopalganj", division: "Dhaka", areas: ["Gopalganj Sadar", "Kashiani", "Kotalipara", "Muksudpur", "Tungipara"] },
  { name: "Kishoreganj", division: "Dhaka", areas: ["Austagram", "Bajitpur", "Bhairab", "Hossainpur", "Itna", "Karimganj", "Katiadi", "Kishoreganj Sadar", "Kuliarchar", "Mithamain", "Nikli", "Pakundia", "Tarail"] },
  { name: "Madaripur", division: "Dhaka", areas: ["Dasar", "Kalkini", "Madaripur Sadar", "Rajoir", "Shibchar"] },
  { name: "Manikganj", division: "Dhaka", areas: ["Daulatpur", "Ghior", "Harirampur", "Manikganj Sadar", "Saturia", "Shibalay", "Singair"] },
  { name: "Munshiganj", division: "Dhaka", areas: ["Gazaria", "Louhajang", "Munshiganj Sadar", "Sirajdikhan", "Sreenagar", "Tongibari"] },
  { name: "Narayanganj", division: "Dhaka", areas: ["Araihazar", "Bandar", "Narayanganj Sadar", "Rupganj", "Sonargaon"] },
  { name: "Narsingdi", division: "Dhaka", areas: ["Belabo", "Manohardi", "Narsingdi Sadar", "Palash", "Raipura", "Shibpur"] },
  { name: "Rajbari", division: "Dhaka", areas: ["Baliakandi", "Goalanda", "Kalukhali", "Pangsha", "Rajbari Sadar"] },
  { name: "Shariatpur", division: "Dhaka", areas: ["Bhedarganj", "Damudya", "Gosairhat", "Naria", "Shariatpur Sadar", "Zajira"] },
  { name: "Tangail", division: "Dhaka", areas: ["Basail", "Bhuanpur", "Delduar", "Dhanbari", "Ghatail", "Gopalpur", "Kalihati", "Madhupur", "Mirzapur", "Nagarpur", "Sakhipur", "Tangail Sadar"] },
  { name: "Bagerhat", division: "Khulna", areas: ["Bagerhat Sadar", "Chitalmari", "Fakirhat", "Kachua", "Mollahat", "Mongla", "Morelganj", "Rampal", "Sharankhola"] },
  { name: "Chuadanga", division: "Khulna", areas: ["Alamdanga", "Chuadanga Sadar", "Damurhuda", "Jibannagar"] },
  { name: "Jashore", division: "Khulna", areas: ["Abhaynagar", "Bagharpara", "Chaugachha", "Jashore Sadar", "Jhikargachha", "Keshabpur", "Manirampur", "Sharsha"] },
  { name: "Jhenaidah", division: "Khulna", areas: ["Harinakundu", "Jhenaidah Sadar", "Kaliganj", "Kotchandpur", "Maheshpur", "Shailkupa"] },
  { name: "Khulna", division: "Khulna", areas: ["Batiaghata", "Dacope", "Dighalia", "Dumuria", "Koyra", "Paikgachha", "Phultala", "Rupsa", "Terokhada"] },
  { name: "Kushtia", division: "Khulna", areas: ["Bheramara", "Daulatpur", "Khoksa", "Kumarkhali", "Kushtia Sadar", "Mirpur"] },
  { name: "Magura", division: "Khulna", areas: ["Magura Sadar", "Mohammadpur", "Shalikha", "Sreepur"] },
  { name: "Meherpur", division: "Khulna", areas: ["Gangni", "Meherpur Sadar", "Mujibnagar"] },
  { name: "Narail", division: "Khulna", areas: ["Kalia", "Lohagara", "Narail Sadar"] },
  { name: "Satkhira", division: "Khulna", areas: ["Ashashuni", "Debhata", "Kalaroa", "Kaliganj", "Satkhira Sadar", "Shyamnagar", "Tala"] },
  { name: "Jamalpur", division: "Mymensingh", areas: ["Bakshiganj", "Dewanganj", "Islampur", "Jamalpur Sadar", "Madarganj", "Melandaha", "Sarishabari"] },
  { name: "Mymensingh", division: "Mymensingh", areas: ["Bhaluka", "Dhobaura", "Fulbaria", "Fulpur", "Gafargaon", "Gouripur", "Haluaghat", "Ishwarganj", "Muktagachha", "Mymensingh Sadar", "Nandail", "Tarakanda", "Trishal"] },
  { name: "Netrakona", division: "Mymensingh", areas: ["Atpara", "Barhatta", "Durgapur", "Kalmakanda", "Kendua", "Khaliajuri", "Madan", "Mohanganj", "Netrakona Sadar", "Purbadhala"] },
  { name: "Sherpur", division: "Mymensingh", areas: ["Jhenaigati", "Nakla", "Nalitabari", "Sherpur Sadar", "Sreebardi"] },
  { name: "Bogura", division: "Rajshahi", areas: ["Adamdighi", "Bogura Sadar", "Dhunat", "Dupchachia", "Gabtali", "Kahaloo", "Nandigram", "Sariakandi", "Shajahanpur", "Sherpur", "Shibganj", "Sonatala"] },
  { name: "Chapainababganj", division: "Rajshahi", areas: ["Bholahat", "Chapainawabganj Sadar", "Gomastapur", "Nachole", "Shibganj"] },
  { name: "Joypurhat", division: "Rajshahi", areas: ["Akkelpur", "Joypurhat Sadar", "Kalai", "Khetlal", "Panchbibi"] },
  { name: "Naogaon", division: "Rajshahi", areas: ["Atrai", "Badalgachhi", "Dhamoirhat", "Mahadebpur", "Manda", "Naogaon Sadar", "Niamatpur", "Patnitala", "Porsha", "Raninagar", "Sapahar"] },
  { name: "Natore", division: "Rajshahi", areas: ["Bagatipara", "Baraigram", "Gurudaspur", "Lalpur", "Naldanga", "Natore Sadar", "Singra"] },
  { name: "Pabna", division: "Rajshahi", areas: ["Atgharia", "Bera", "Bhangura", "Chatmohar", "Faridpur", "Ishwardi", "Pabna Sadar", "Santhia", "Sujanagar"] },
  { name: "Rajshahi", division: "Rajshahi", areas: ["Bagha", "Bagmara", "Charghat", "Durgapur", "Godagari", "Mohanpur", "Paba", "Puthia", "Tanore"] },
  { name: "Sirajganj", division: "Rajshahi", areas: ["Belkuchi", "Chouhali", "Kamarkhanda", "Kazipur", "Rayganj", "Shahjadpur", "Sirajganj Sadar", "Tarash", "Ullapara"] },
  { name: "Dinajpur", division: "Rangpur", areas: ["Birampur", "Birganj", "Birol", "Bochaganj", "Chirirbandar", "Dinajpur Sadar", "Fulbari", "Ghoraghat", "Hakimpur", "Kaharole", "Khansama", "Nababganj", "Parbatipur"] },
  { name: "Gaibandha", division: "Rangpur", areas: ["Fulchhari", "Gaibandha Sadar", "Gobindaganj", "Palashbari", "Sadullapur", "Saghata", "Sundarganj"] },
  { name: "Kurigram", division: "Rangpur", areas: ["Bhurungamari", "Chilmari", "Kurigram Sadar", "Nageshwari", "Phulbari", "Rajarhat", "Rajibpur", "Roumari", "Ulipur"] },
  { name: "Lalmonirhat", division: "Rangpur", areas: ["Aditmari", "Hatibandha", "Kaliganj", "Lalmonirhat Sadar", "Patgram"] },
  { name: "Nilphamari", division: "Rangpur", areas: ["Dimla", "Domar", "Jaldhaka", "Kishoreganj", "Nilphamari Sadar", "Saidpur"] },
  { name: "Panchagarh", division: "Rangpur", areas: ["Atowari", "Boda", "Debiganj", "Panchagarh Sadar", "Tentulia"] },
  { name: "Rangpur", division: "Rangpur", areas: ["Badarganj", "Gangachara", "Kaunia", "Mithapukur", "Pirgachha", "Pirganj", "Rangpur Sadar", "Taraganj"] },
  { name: "Thakurgaon", division: "Rangpur", areas: ["Baliadangi", "Haripur", "Pirganj", "Ranishankail", "Thakurgaon Sadar"] },
  { name: "Habiganj", division: "Sylhet", areas: ["Ajmiriganj", "Bahubal", "Baniachong", "Chunarughat", "Habiganj Sadar", "Lakhai", "Madhabpur", "Nabiganj", "Shayestaganj"] },
  { name: "Moulvibazar", division: "Sylhet", areas: ["Baralekha", "Juri", "Kamalganj", "Kulaura", "Moulvibazar Sadar", "Rajnagar", "Sreemangal"] },
  { name: "Sunamganj", division: "Sylhet", areas: ["Bishwambharpur", "Chhatak", "Derai", "Dharmapasha", "Dowarabazar", "Jagannathpur", "Jamalganj", "Madhyanagar", "Shalla", "Shantiganj", "Sunamganj Sadar", "Tahirpur"] },
  { name: "Sylhet", division: "Sylhet", areas: ["Balaganj", "Beanibazar", "Bishwanath", "Companiganj", "Dakkhin Surma", "Fenchuganj", "Golapganj", "Gowainghat", "Jaintapur", "Kanaighat", "Osmaninagar", "Sylhet Sadar", "Zakiganj"] },
];

export function districtByName(name: string): BdDistrict | undefined {
  return BD_DISTRICTS.find((d) => d.name === name);
}

/**
 * Block / Sector suggestions for well-known planned areas only.
 * Mirpur is laid out in numbered Sections and Uttara in numbered
 * Sectors (1-14); Mohammadpur / Bashundhara side uses blocks. These
 * are SUGGESTIONS in a free-text field — anything can be typed.
 */
export function blockSuggestions(thana: string): string[] {
  const t = thana.toLowerCase();
  if (t.includes("mirpur") || t.includes("pallabi") || t.includes("shah ali") || t.includes("kafrul") || t.includes("rupnagar") || t.includes("darus"))
    return [1, 2, 3, 6, 7, 10, 11, 12, 13, 14].map((n) => `Section ${n}`).concat(["Block A", "Block B", "Block C", "Block D"]);
  if (t.includes("uttara"))
    return Array.from({ length: 14 }, (_, i) => `Sector ${i + 1}`);
  if (t.includes("mohammadpur") || t.includes("adabor"))
    return ["Block A", "Block B", "Block C", "Block D", "Block E", "Block F", "Shekhertek", "Shyamoli", "Lalmatia"];
  if (t.includes("badda") || t.includes("vatara") || t.includes("gulshan"))
    return ["Block A", "Block B", "Block C", "Block D", "Block E", "Block F", "Block G", "Block H", "Block I", "Bashundhara R/A", "Baridhara", "Niketan"];
  if (t.includes("dhanmondi") || t.includes("hazaribagh") || t.includes("kalabagan"))
    return ["Dhanmondi", "Jigatola", "Shankar", "Lalmatia"];
  return [];
}
