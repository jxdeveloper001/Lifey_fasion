// Bangladesh districts with their real thanas / upazilas, bundled for
// the Manage Addresses form (district -> thana/area dependent select).
//
// Sources (open datasets, fetched and cross-checked 2026-12-17):
// - Upazilas (495): nuhil/bangladesh-geocode, BBS-based hierarchy
//   https://github.com/nuhil/bangladesh-geocode
// - Metropolitan thanas (108): thikkit dataset
//   https://github.com/rockyhaque/thikkit-npm
// District spellings follow Lifey's existing saved-address names
// (Barishal, Bogura, Cumilla, Jashore, Khagrachhari, Netrokona).
// Tongi is included as a Gazipur area alongside Tongi East/West thanas.

export interface BdArea {
  name: string;
  kind: "thana" | "upazila";
}

export interface BdDistrict {
  name: string;
  division: string;
  areas: BdArea[];
}

export const BD_DISTRICTS: BdDistrict[] = [
  { name: "Dhaka", division: "Dhaka", areas: [{ name: "Adabor", kind: "thana" }, { name: "Badda", kind: "thana" }, { name: "Banani", kind: "thana" }, { name: "Bangshal", kind: "thana" }, { name: "Bhasantek", kind: "thana" }, { name: "Bhatara", kind: "thana" }, { name: "Cantonment", kind: "thana" }, { name: "Chawkbazar", kind: "thana" }, { name: "Dakshinkhan", kind: "thana" }, { name: "Darus Salam", kind: "thana" }, { name: "Demra", kind: "thana" }, { name: "Dhanmondi", kind: "thana" }, { name: "Gandaria", kind: "thana" }, { name: "Gulshan", kind: "thana" }, { name: "Hatirjheel", kind: "thana" }, { name: "Hazaribagh", kind: "thana" }, { name: "Jatrabari", kind: "thana" }, { name: "Kadamtali", kind: "thana" }, { name: "Kafrul", kind: "thana" }, { name: "Kalabagan", kind: "thana" }, { name: "Kamrangirchar", kind: "thana" }, { name: "Khilgaon", kind: "thana" }, { name: "Khilkhet", kind: "thana" }, { name: "Kotwali", kind: "thana" }, { name: "Lalbagh", kind: "thana" }, { name: "Mirpur", kind: "thana" }, { name: "Mohammadpur", kind: "thana" }, { name: "Motijheel", kind: "thana" }, { name: "Mugda", kind: "thana" }, { name: "New Market", kind: "thana" }, { name: "Pallabi", kind: "thana" }, { name: "Paltan", kind: "thana" }, { name: "Ramna", kind: "thana" }, { name: "Rampura", kind: "thana" }, { name: "Rupnagar", kind: "thana" }, { name: "Sabujbagh", kind: "thana" }, { name: "Shah Ali", kind: "thana" }, { name: "Shahbagh", kind: "thana" }, { name: "Shahjahanpur", kind: "thana" }, { name: "Sher-e-Bangla Nagar", kind: "thana" }, { name: "Shyampur", kind: "thana" }, { name: "Sutrapur", kind: "thana" }, { name: "Tejgaon", kind: "thana" }, { name: "Tejgaon Industrial Area", kind: "thana" }, { name: "Turag", kind: "thana" }, { name: "Uttara", kind: "thana" }, { name: "Uttara East", kind: "thana" }, { name: "Uttara West", kind: "thana" }, { name: "Uttarkhan", kind: "thana" }, { name: "Wari", kind: "thana" }, { name: "Dhamrai", kind: "upazila" }, { name: "Dohar", kind: "upazila" }, { name: "Keraniganj", kind: "upazila" }, { name: "Nawabganj", kind: "upazila" }, { name: "Savar", kind: "upazila" }] },
  { name: "Faridpur", division: "Dhaka", areas: [{ name: "Alfadanga", kind: "upazila" }, { name: "Bhanga", kind: "upazila" }, { name: "Boalmari", kind: "upazila" }, { name: "Char Bhadrasan", kind: "upazila" }, { name: "Faridpur Sadar", kind: "upazila" }, { name: "Madhukhali", kind: "upazila" }, { name: "Nagarkanda", kind: "upazila" }, { name: "Sadarpur", kind: "upazila" }, { name: "Saltha", kind: "upazila" }] },
  { name: "Gazipur", division: "Dhaka", areas: [{ name: "Basan", kind: "thana" }, { name: "Gachha", kind: "thana" }, { name: "Joydebpur", kind: "thana" }, { name: "Kashimpur", kind: "thana" }, { name: "Konabari", kind: "thana" }, { name: "Pubail", kind: "thana" }, { name: "Tongi", kind: "thana" }, { name: "Tongi East", kind: "thana" }, { name: "Tongi West", kind: "thana" }, { name: "Gazipur Sadar", kind: "upazila" }, { name: "Kaliakair", kind: "upazila" }, { name: "Kaliganj", kind: "upazila" }, { name: "Kapasia", kind: "upazila" }, { name: "Sreepur", kind: "upazila" }] },
  { name: "Gopalganj", division: "Dhaka", areas: [{ name: "Gopalganj Sadar", kind: "upazila" }, { name: "Kashiani", kind: "upazila" }, { name: "Kotalipara", kind: "upazila" }, { name: "Muksudpur", kind: "upazila" }, { name: "Tungipara", kind: "upazila" }] },
  { name: "Kishoreganj", division: "Dhaka", areas: [{ name: "Austagram", kind: "upazila" }, { name: "Bajitpur", kind: "upazila" }, { name: "Bhairab", kind: "upazila" }, { name: "Hossainpur", kind: "upazila" }, { name: "Itna", kind: "upazila" }, { name: "Karimganj", kind: "upazila" }, { name: "Katiadi", kind: "upazila" }, { name: "Kishoreganj Sadar", kind: "upazila" }, { name: "Kuliarchar", kind: "upazila" }, { name: "Mithamain", kind: "upazila" }, { name: "Nikli", kind: "upazila" }, { name: "Pakundia", kind: "upazila" }, { name: "Tarail", kind: "upazila" }] },
  { name: "Madaripur", division: "Dhaka", areas: [{ name: "Dasar", kind: "upazila" }, { name: "Kalkini", kind: "upazila" }, { name: "Madaripur Sadar", kind: "upazila" }, { name: "Rajoir", kind: "upazila" }, { name: "Shibchar", kind: "upazila" }] },
  { name: "Manikganj", division: "Dhaka", areas: [{ name: "Daulatpur", kind: "upazila" }, { name: "Ghior", kind: "upazila" }, { name: "Harirampur", kind: "upazila" }, { name: "Manikganj Sadar", kind: "upazila" }, { name: "Saturia", kind: "upazila" }, { name: "Shibalay", kind: "upazila" }, { name: "Singair", kind: "upazila" }] },
  { name: "Munshiganj", division: "Dhaka", areas: [{ name: "Gazaria", kind: "upazila" }, { name: "Louhajang", kind: "upazila" }, { name: "Munshiganj Sadar", kind: "upazila" }, { name: "Sirajdikhan", kind: "upazila" }, { name: "Sreenagar", kind: "upazila" }, { name: "Tongibari", kind: "upazila" }] },
  { name: "Narayanganj", division: "Dhaka", areas: [{ name: "Fatullah", kind: "thana" }, { name: "Siddhirganj", kind: "thana" }, { name: "Araihazar", kind: "upazila" }, { name: "Bandar", kind: "upazila" }, { name: "Narayanganj Sadar", kind: "upazila" }, { name: "Rupganj", kind: "upazila" }, { name: "Sonargaon", kind: "upazila" }] },
  { name: "Narsingdi", division: "Dhaka", areas: [{ name: "Belabo", kind: "upazila" }, { name: "Manohardi", kind: "upazila" }, { name: "Narsingdi Sadar", kind: "upazila" }, { name: "Palash", kind: "upazila" }, { name: "Raipura", kind: "upazila" }, { name: "Shibpur", kind: "upazila" }] },
  { name: "Rajbari", division: "Dhaka", areas: [{ name: "Baliakandi", kind: "upazila" }, { name: "Goalanda", kind: "upazila" }, { name: "Kalukhali", kind: "upazila" }, { name: "Pangsha", kind: "upazila" }, { name: "Rajbari Sadar", kind: "upazila" }] },
  { name: "Shariatpur", division: "Dhaka", areas: [{ name: "Bhedarganj", kind: "upazila" }, { name: "Damudya", kind: "upazila" }, { name: "Gosairhat", kind: "upazila" }, { name: "Naria", kind: "upazila" }, { name: "Shariatpur Sadar", kind: "upazila" }, { name: "Zajira", kind: "upazila" }] },
  { name: "Tangail", division: "Dhaka", areas: [{ name: "Basail", kind: "upazila" }, { name: "Bhuanpur", kind: "upazila" }, { name: "Delduar", kind: "upazila" }, { name: "Dhanbari", kind: "upazila" }, { name: "Ghatail", kind: "upazila" }, { name: "Gopalpur", kind: "upazila" }, { name: "Kalihati", kind: "upazila" }, { name: "Madhupur", kind: "upazila" }, { name: "Mirzapur", kind: "upazila" }, { name: "Nagarpur", kind: "upazila" }, { name: "Sakhipur", kind: "upazila" }, { name: "Tangail Sadar", kind: "upazila" }] },
  { name: "Bandarban", division: "Chattogram", areas: [{ name: "Alikadam", kind: "upazila" }, { name: "Bandarban Sadar", kind: "upazila" }, { name: "Lama", kind: "upazila" }, { name: "Naikkhongchhari", kind: "upazila" }, { name: "Rowangchhari", kind: "upazila" }, { name: "Ruma", kind: "upazila" }, { name: "Thanchi", kind: "upazila" }] },
  { name: "Brahmanbaria", division: "Chattogram", areas: [{ name: "Akhaura", kind: "upazila" }, { name: "Ashuganj", kind: "upazila" }, { name: "Banchharampur", kind: "upazila" }, { name: "Bijoynagar", kind: "upazila" }, { name: "Brahmanbaria Sadar", kind: "upazila" }, { name: "Kasba", kind: "upazila" }, { name: "Nabinagar", kind: "upazila" }, { name: "Nasirnagar", kind: "upazila" }, { name: "Sarail", kind: "upazila" }] },
  { name: "Chandpur", division: "Chattogram", areas: [{ name: "Chandpur Sadar", kind: "upazila" }, { name: "Faridganj", kind: "upazila" }, { name: "Haimchar", kind: "upazila" }, { name: "Hajiganj", kind: "upazila" }, { name: "Kachua", kind: "upazila" }, { name: "Matlab Dakkhin", kind: "upazila" }, { name: "Matlab Uttar", kind: "upazila" }, { name: "Shahrasti", kind: "upazila" }] },
  { name: "Chattogram", division: "Chattogram", areas: [{ name: "Akbarshah", kind: "thana" }, { name: "Bakalia", kind: "thana" }, { name: "Bandar", kind: "thana" }, { name: "Bayazid", kind: "thana" }, { name: "Chandgaon", kind: "thana" }, { name: "Chawkbazar", kind: "thana" }, { name: "Double Mooring", kind: "thana" }, { name: "EPZ", kind: "thana" }, { name: "Halishahar", kind: "thana" }, { name: "Karnaphuli", kind: "thana" }, { name: "Khulshi", kind: "thana" }, { name: "Kotwali", kind: "thana" }, { name: "Pahartali", kind: "thana" }, { name: "Panchlaish", kind: "thana" }, { name: "Patenga", kind: "thana" }, { name: "Sadarghat", kind: "thana" }, { name: "Anwara", kind: "upazila" }, { name: "Banshkhali", kind: "upazila" }, { name: "Boalkhali", kind: "upazila" }, { name: "Chandanaish", kind: "upazila" }, { name: "Fatikchhari", kind: "upazila" }, { name: "Hathazari", kind: "upazila" }, { name: "Lohagara", kind: "upazila" }, { name: "Mirsarai", kind: "upazila" }, { name: "Patiya", kind: "upazila" }, { name: "Rangunia", kind: "upazila" }, { name: "Raozan", kind: "upazila" }, { name: "Sandwip", kind: "upazila" }, { name: "Satkania", kind: "upazila" }, { name: "Sitakunda", kind: "upazila" }] },
  { name: "Cox's Bazar", division: "Chattogram", areas: [{ name: "Chakaria", kind: "upazila" }, { name: "Coxs Bazar Sadar", kind: "upazila" }, { name: "Eidgaon", kind: "upazila" }, { name: "Kutubdia", kind: "upazila" }, { name: "Maheshkhali", kind: "upazila" }, { name: "Pekua", kind: "upazila" }, { name: "Ramu", kind: "upazila" }, { name: "Teknaf", kind: "upazila" }, { name: "Ukhia", kind: "upazila" }] },
  { name: "Cumilla", division: "Chattogram", areas: [{ name: "Adarsha Sadar", kind: "upazila" }, { name: "Barura", kind: "upazila" }, { name: "Brahmanpara", kind: "upazila" }, { name: "Burichang", kind: "upazila" }, { name: "Chandina", kind: "upazila" }, { name: "Chauddagram", kind: "upazila" }, { name: "Daudkandi", kind: "upazila" }, { name: "Debidwar", kind: "upazila" }, { name: "Homna", kind: "upazila" }, { name: "Laksam", kind: "upazila" }, { name: "Lalmai", kind: "upazila" }, { name: "Manoharganj", kind: "upazila" }, { name: "Meghna", kind: "upazila" }, { name: "Muradnagar", kind: "upazila" }, { name: "Nangalkot", kind: "upazila" }, { name: "Sadar Dakkhin", kind: "upazila" }, { name: "Titas", kind: "upazila" }] },
  { name: "Feni", division: "Chattogram", areas: [{ name: "Chhagalnaiya", kind: "upazila" }, { name: "Daganbhuiyan", kind: "upazila" }, { name: "Feni Sadar", kind: "upazila" }, { name: "Fulgazi", kind: "upazila" }, { name: "Parashuram", kind: "upazila" }, { name: "Sonagazi", kind: "upazila" }] },
  { name: "Khagrachhari", division: "Chattogram", areas: [{ name: "Dighinala", kind: "upazila" }, { name: "Guimara", kind: "upazila" }, { name: "Khagrachhari Sadar", kind: "upazila" }, { name: "Lakkhichhari", kind: "upazila" }, { name: "Mahalchhari", kind: "upazila" }, { name: "Manikchhari", kind: "upazila" }, { name: "Matiranga", kind: "upazila" }, { name: "Panchhari", kind: "upazila" }, { name: "Ramgarh", kind: "upazila" }] },
  { name: "Lakshmipur", division: "Chattogram", areas: [{ name: "Kamalnagar", kind: "upazila" }, { name: "Lakshmipur Sadar", kind: "upazila" }, { name: "Raipur", kind: "upazila" }, { name: "Ramganj", kind: "upazila" }, { name: "Ramgati", kind: "upazila" }] },
  { name: "Noakhali", division: "Chattogram", areas: [{ name: "Begumganj", kind: "upazila" }, { name: "Chatkhil", kind: "upazila" }, { name: "Companiganj", kind: "upazila" }, { name: "Hatiya", kind: "upazila" }, { name: "Kabirhat", kind: "upazila" }, { name: "Noakhali Sadar", kind: "upazila" }, { name: "Senbag", kind: "upazila" }, { name: "Sonaimuri", kind: "upazila" }, { name: "Subarnachar", kind: "upazila" }] },
  { name: "Rangamati", division: "Chattogram", areas: [{ name: "Baghaichhari", kind: "upazila" }, { name: "Barkal", kind: "upazila" }, { name: "Belaichhari", kind: "upazila" }, { name: "Jurachhari", kind: "upazila" }, { name: "Kaptai", kind: "upazila" }, { name: "Kawkhali", kind: "upazila" }, { name: "Langadu", kind: "upazila" }, { name: "Naniarchar", kind: "upazila" }, { name: "Rajasthali", kind: "upazila" }, { name: "Rangamati Sadar", kind: "upazila" }] },
  { name: "Bagerhat", division: "Khulna", areas: [{ name: "Bagerhat Sadar", kind: "upazila" }, { name: "Chitalmari", kind: "upazila" }, { name: "Fakirhat", kind: "upazila" }, { name: "Kachua", kind: "upazila" }, { name: "Mollahat", kind: "upazila" }, { name: "Mongla", kind: "upazila" }, { name: "Morelganj", kind: "upazila" }, { name: "Rampal", kind: "upazila" }, { name: "Sharankhola", kind: "upazila" }] },
  { name: "Chuadanga", division: "Khulna", areas: [{ name: "Alamdanga", kind: "upazila" }, { name: "Chuadanga Sadar", kind: "upazila" }, { name: "Damurhuda", kind: "upazila" }, { name: "Jibannagar", kind: "upazila" }] },
  { name: "Jashore", division: "Khulna", areas: [{ name: "Abhaynagar", kind: "upazila" }, { name: "Bagharpara", kind: "upazila" }, { name: "Chaugachha", kind: "upazila" }, { name: "Jashore Sadar", kind: "upazila" }, { name: "Jhikargachha", kind: "upazila" }, { name: "Keshabpur", kind: "upazila" }, { name: "Manirampur", kind: "upazila" }, { name: "Sharsha", kind: "upazila" }] },
  { name: "Jhenaidah", division: "Khulna", areas: [{ name: "Harinakundu", kind: "upazila" }, { name: "Jhenaidah Sadar", kind: "upazila" }, { name: "Kaliganj", kind: "upazila" }, { name: "Kotchandpur", kind: "upazila" }, { name: "Maheshpur", kind: "upazila" }, { name: "Shailkupa", kind: "upazila" }] },
  { name: "Khulna", division: "Khulna", areas: [{ name: "Aronghata", kind: "thana" }, { name: "Daulatpur", kind: "thana" }, { name: "Harintana", kind: "thana" }, { name: "Khalishpur", kind: "thana" }, { name: "Khan Jahan Ali", kind: "thana" }, { name: "Khulna Sadar", kind: "thana" }, { name: "Labanchara", kind: "thana" }, { name: "Sonadanga", kind: "thana" }, { name: "Batiaghata", kind: "upazila" }, { name: "Dacope", kind: "upazila" }, { name: "Dighalia", kind: "upazila" }, { name: "Dumuria", kind: "upazila" }, { name: "Koyra", kind: "upazila" }, { name: "Paikgachha", kind: "upazila" }, { name: "Phultala", kind: "upazila" }, { name: "Rupsa", kind: "upazila" }, { name: "Terokhada", kind: "upazila" }] },
  { name: "Kushtia", division: "Khulna", areas: [{ name: "Bheramara", kind: "upazila" }, { name: "Daulatpur", kind: "upazila" }, { name: "Khoksa", kind: "upazila" }, { name: "Kumarkhali", kind: "upazila" }, { name: "Kushtia Sadar", kind: "upazila" }, { name: "Mirpur", kind: "upazila" }] },
  { name: "Magura", division: "Khulna", areas: [{ name: "Magura Sadar", kind: "upazila" }, { name: "Mohammadpur", kind: "upazila" }, { name: "Shalikha", kind: "upazila" }, { name: "Sreepur", kind: "upazila" }] },
  { name: "Meherpur", division: "Khulna", areas: [{ name: "Gangni", kind: "upazila" }, { name: "Meherpur Sadar", kind: "upazila" }, { name: "Mujibnagar", kind: "upazila" }] },
  { name: "Narail", division: "Khulna", areas: [{ name: "Kalia", kind: "upazila" }, { name: "Lohagara", kind: "upazila" }, { name: "Narail Sadar", kind: "upazila" }] },
  { name: "Satkhira", division: "Khulna", areas: [{ name: "Ashashuni", kind: "upazila" }, { name: "Debhata", kind: "upazila" }, { name: "Kalaroa", kind: "upazila" }, { name: "Kaliganj", kind: "upazila" }, { name: "Satkhira Sadar", kind: "upazila" }, { name: "Shyamnagar", kind: "upazila" }, { name: "Tala", kind: "upazila" }] },
  { name: "Bogura", division: "Rajshahi", areas: [{ name: "Adamdighi", kind: "upazila" }, { name: "Bogura Sadar", kind: "upazila" }, { name: "Dhunat", kind: "upazila" }, { name: "Dupchachia", kind: "upazila" }, { name: "Gabtali", kind: "upazila" }, { name: "Kahaloo", kind: "upazila" }, { name: "Nandigram", kind: "upazila" }, { name: "Sariakandi", kind: "upazila" }, { name: "Shajahanpur", kind: "upazila" }, { name: "Sherpur", kind: "upazila" }, { name: "Shibganj", kind: "upazila" }, { name: "Sonatala", kind: "upazila" }] },
  { name: "Chapainawabganj", division: "Rajshahi", areas: [{ name: "Bholahat", kind: "upazila" }, { name: "Chapainawabganj Sadar", kind: "upazila" }, { name: "Gomastapur", kind: "upazila" }, { name: "Nachole", kind: "upazila" }, { name: "Shibganj", kind: "upazila" }] },
  { name: "Joypurhat", division: "Rajshahi", areas: [{ name: "Akkelpur", kind: "upazila" }, { name: "Joypurhat Sadar", kind: "upazila" }, { name: "Kalai", kind: "upazila" }, { name: "Khetlal", kind: "upazila" }, { name: "Panchbibi", kind: "upazila" }] },
  { name: "Naogaon", division: "Rajshahi", areas: [{ name: "Atrai", kind: "upazila" }, { name: "Badalgachhi", kind: "upazila" }, { name: "Dhamoirhat", kind: "upazila" }, { name: "Mahadebpur", kind: "upazila" }, { name: "Manda", kind: "upazila" }, { name: "Naogaon Sadar", kind: "upazila" }, { name: "Niamatpur", kind: "upazila" }, { name: "Patnitala", kind: "upazila" }, { name: "Porsha", kind: "upazila" }, { name: "Raninagar", kind: "upazila" }, { name: "Sapahar", kind: "upazila" }] },
  { name: "Natore", division: "Rajshahi", areas: [{ name: "Bagatipara", kind: "upazila" }, { name: "Baraigram", kind: "upazila" }, { name: "Gurudaspur", kind: "upazila" }, { name: "Lalpur", kind: "upazila" }, { name: "Naldanga", kind: "upazila" }, { name: "Natore Sadar", kind: "upazila" }, { name: "Singra", kind: "upazila" }] },
  { name: "Pabna", division: "Rajshahi", areas: [{ name: "Atgharia", kind: "upazila" }, { name: "Bera", kind: "upazila" }, { name: "Bhangura", kind: "upazila" }, { name: "Chatmohar", kind: "upazila" }, { name: "Faridpur", kind: "upazila" }, { name: "Ishwardi", kind: "upazila" }, { name: "Pabna Sadar", kind: "upazila" }, { name: "Santhia", kind: "upazila" }, { name: "Sujanagar", kind: "upazila" }] },
  { name: "Rajshahi", division: "Rajshahi", areas: [{ name: "Boalia", kind: "thana" }, { name: "Chandrima", kind: "thana" }, { name: "Kashiadanga", kind: "thana" }, { name: "Motihar", kind: "thana" }, { name: "Rajpara", kind: "thana" }, { name: "Shah Makhdum", kind: "thana" }, { name: "Bagha", kind: "upazila" }, { name: "Bagmara", kind: "upazila" }, { name: "Charghat", kind: "upazila" }, { name: "Durgapur", kind: "upazila" }, { name: "Godagari", kind: "upazila" }, { name: "Mohanpur", kind: "upazila" }, { name: "Paba", kind: "upazila" }, { name: "Puthia", kind: "upazila" }, { name: "Tanore", kind: "upazila" }] },
  { name: "Sirajganj", division: "Rajshahi", areas: [{ name: "Belkuchi", kind: "upazila" }, { name: "Chouhali", kind: "upazila" }, { name: "Kamarkhanda", kind: "upazila" }, { name: "Kazipur", kind: "upazila" }, { name: "Rayganj", kind: "upazila" }, { name: "Shahjadpur", kind: "upazila" }, { name: "Sirajganj Sadar", kind: "upazila" }, { name: "Tarash", kind: "upazila" }, { name: "Ullapara", kind: "upazila" }] },
  { name: "Barguna", division: "Barishal", areas: [{ name: "Amtali", kind: "upazila" }, { name: "Bamna", kind: "upazila" }, { name: "Barguna Sadar", kind: "upazila" }, { name: "Betagi", kind: "upazila" }, { name: "Patharghata", kind: "upazila" }, { name: "Taltali", kind: "upazila" }] },
  { name: "Barishal", division: "Barishal", areas: [{ name: "Airport", kind: "thana" }, { name: "Bandar", kind: "thana" }, { name: "Kawnia", kind: "thana" }, { name: "Kotwali", kind: "thana" }, { name: "Agailjhara", kind: "upazila" }, { name: "Babuganj", kind: "upazila" }, { name: "Bakerganj", kind: "upazila" }, { name: "Banaripara", kind: "upazila" }, { name: "Barishal Sadar (Kotwali)", kind: "upazila" }, { name: "Gaurnadi", kind: "upazila" }, { name: "Hijla", kind: "upazila" }, { name: "Mehendiganj", kind: "upazila" }, { name: "Muladi", kind: "upazila" }, { name: "Ujirpur", kind: "upazila" }] },
  { name: "Bhola", division: "Barishal", areas: [{ name: "Bhola Sadar", kind: "upazila" }, { name: "Borhanuddin", kind: "upazila" }, { name: "Charfasson", kind: "upazila" }, { name: "Daulatkhan", kind: "upazila" }, { name: "Lalmohan", kind: "upazila" }, { name: "Monpura", kind: "upazila" }, { name: "Tazumuddin", kind: "upazila" }] },
  { name: "Jhalokati", division: "Barishal", areas: [{ name: "Jhalokathi Sadar", kind: "upazila" }, { name: "Kanthalia", kind: "upazila" }, { name: "Nalchhity", kind: "upazila" }, { name: "Rajapur", kind: "upazila" }] },
  { name: "Patuakhali", division: "Barishal", areas: [{ name: "Bauphal", kind: "upazila" }, { name: "Dashmina", kind: "upazila" }, { name: "Dumki", kind: "upazila" }, { name: "Galachipa", kind: "upazila" }, { name: "Kalapara", kind: "upazila" }, { name: "Mirzaganj", kind: "upazila" }, { name: "Patuakhali Sadar", kind: "upazila" }, { name: "Rangabali", kind: "upazila" }] },
  { name: "Pirojpur", division: "Barishal", areas: [{ name: "Bhandaria", kind: "upazila" }, { name: "Indurkani", kind: "upazila" }, { name: "Kawkhali", kind: "upazila" }, { name: "Mathbaria", kind: "upazila" }, { name: "Nazirpur", kind: "upazila" }, { name: "Nesarabad (Swarupkathi)", kind: "upazila" }, { name: "Pirojpur Sadar", kind: "upazila" }] },
  { name: "Habiganj", division: "Sylhet", areas: [{ name: "Ajmiriganj", kind: "upazila" }, { name: "Bahubal", kind: "upazila" }, { name: "Baniachong", kind: "upazila" }, { name: "Chunarughat", kind: "upazila" }, { name: "Habiganj Sadar", kind: "upazila" }, { name: "Lakhai", kind: "upazila" }, { name: "Madhabpur", kind: "upazila" }, { name: "Nabiganj", kind: "upazila" }, { name: "Shayestaganj", kind: "upazila" }] },
  { name: "Moulvibazar", division: "Sylhet", areas: [{ name: "Baralekha", kind: "upazila" }, { name: "Juri", kind: "upazila" }, { name: "Kamalganj", kind: "upazila" }, { name: "Kulaura", kind: "upazila" }, { name: "Moulvibazar Sadar", kind: "upazila" }, { name: "Rajnagar", kind: "upazila" }, { name: "Sreemangal", kind: "upazila" }] },
  { name: "Sunamganj", division: "Sylhet", areas: [{ name: "Bishwambharpur", kind: "upazila" }, { name: "Chhatak", kind: "upazila" }, { name: "Derai", kind: "upazila" }, { name: "Dharmapasha", kind: "upazila" }, { name: "Dowarabazar", kind: "upazila" }, { name: "Jagannathpur", kind: "upazila" }, { name: "Jamalganj", kind: "upazila" }, { name: "Madhyanagar", kind: "upazila" }, { name: "Shalla", kind: "upazila" }, { name: "Shantiganj", kind: "upazila" }, { name: "Sunamganj Sadar", kind: "upazila" }, { name: "Tahirpur", kind: "upazila" }] },
  { name: "Sylhet", division: "Sylhet", areas: [{ name: "Airport", kind: "thana" }, { name: "Jalalabad", kind: "thana" }, { name: "Kotwali", kind: "thana" }, { name: "Moglabazar", kind: "thana" }, { name: "Shah Paran", kind: "thana" }, { name: "Balaganj", kind: "upazila" }, { name: "Beanibazar", kind: "upazila" }, { name: "Bishwanath", kind: "upazila" }, { name: "Companiganj", kind: "upazila" }, { name: "Dakkhin Surma", kind: "upazila" }, { name: "Fenchuganj", kind: "upazila" }, { name: "Golapganj", kind: "upazila" }, { name: "Gowainghat", kind: "upazila" }, { name: "Jaintapur", kind: "upazila" }, { name: "Kanaighat", kind: "upazila" }, { name: "Osmaninagar", kind: "upazila" }, { name: "Sylhet Sadar", kind: "upazila" }, { name: "Zakiganj", kind: "upazila" }] },
  { name: "Dinajpur", division: "Rangpur", areas: [{ name: "Birampur", kind: "upazila" }, { name: "Birganj", kind: "upazila" }, { name: "Birol", kind: "upazila" }, { name: "Bochaganj", kind: "upazila" }, { name: "Chirirbandar", kind: "upazila" }, { name: "Dinajpur Sadar", kind: "upazila" }, { name: "Fulbari", kind: "upazila" }, { name: "Ghoraghat", kind: "upazila" }, { name: "Hakimpur", kind: "upazila" }, { name: "Kaharole", kind: "upazila" }, { name: "Khansama", kind: "upazila" }, { name: "Nababganj", kind: "upazila" }, { name: "Parbatipur", kind: "upazila" }] },
  { name: "Gaibandha", division: "Rangpur", areas: [{ name: "Fulchhari", kind: "upazila" }, { name: "Gaibandha Sadar", kind: "upazila" }, { name: "Gobindaganj", kind: "upazila" }, { name: "Palashbari", kind: "upazila" }, { name: "Sadullapur", kind: "upazila" }, { name: "Saghata", kind: "upazila" }, { name: "Sundarganj", kind: "upazila" }] },
  { name: "Kurigram", division: "Rangpur", areas: [{ name: "Bhurungamari", kind: "upazila" }, { name: "Chilmari", kind: "upazila" }, { name: "Kurigram Sadar", kind: "upazila" }, { name: "Nageshwari", kind: "upazila" }, { name: "Phulbari", kind: "upazila" }, { name: "Rajarhat", kind: "upazila" }, { name: "Rajibpur", kind: "upazila" }, { name: "Roumari", kind: "upazila" }, { name: "Ulipur", kind: "upazila" }] },
  { name: "Lalmonirhat", division: "Rangpur", areas: [{ name: "Aditmari", kind: "upazila" }, { name: "Hatibandha", kind: "upazila" }, { name: "Kaliganj", kind: "upazila" }, { name: "Lalmonirhat Sadar", kind: "upazila" }, { name: "Patgram", kind: "upazila" }] },
  { name: "Nilphamari", division: "Rangpur", areas: [{ name: "Dimla", kind: "upazila" }, { name: "Domar", kind: "upazila" }, { name: "Jaldhaka", kind: "upazila" }, { name: "Kishoreganj", kind: "upazila" }, { name: "Nilphamari Sadar", kind: "upazila" }, { name: "Saidpur", kind: "upazila" }] },
  { name: "Panchagarh", division: "Rangpur", areas: [{ name: "Atowari", kind: "upazila" }, { name: "Boda", kind: "upazila" }, { name: "Debiganj", kind: "upazila" }, { name: "Panchagarh Sadar", kind: "upazila" }, { name: "Tentulia", kind: "upazila" }] },
  { name: "Rangpur", division: "Rangpur", areas: [{ name: "Hajirhat", kind: "thana" }, { name: "Haragach", kind: "thana" }, { name: "Kotwali", kind: "thana" }, { name: "Mahiganj", kind: "thana" }, { name: "Tajhat", kind: "thana" }, { name: "Badarganj", kind: "upazila" }, { name: "Gangachara", kind: "upazila" }, { name: "Kaunia", kind: "upazila" }, { name: "Mithapukur", kind: "upazila" }, { name: "Pirgachha", kind: "upazila" }, { name: "Pirganj", kind: "upazila" }, { name: "Rangpur Sadar", kind: "upazila" }, { name: "Taraganj", kind: "upazila" }] },
  { name: "Thakurgaon", division: "Rangpur", areas: [{ name: "Baliadangi", kind: "upazila" }, { name: "Haripur", kind: "upazila" }, { name: "Pirganj", kind: "upazila" }, { name: "Ranishankail", kind: "upazila" }, { name: "Thakurgaon Sadar", kind: "upazila" }] },
  { name: "Jamalpur", division: "Mymensingh", areas: [{ name: "Bakshiganj", kind: "upazila" }, { name: "Dewanganj", kind: "upazila" }, { name: "Islampur", kind: "upazila" }, { name: "Jamalpur Sadar", kind: "upazila" }, { name: "Madarganj", kind: "upazila" }, { name: "Melandaha", kind: "upazila" }, { name: "Sarishabari", kind: "upazila" }] },
  { name: "Mymensingh", division: "Mymensingh", areas: [{ name: "Akua", kind: "thana" }, { name: "Gobindaganj", kind: "thana" }, { name: "Kewatkhali", kind: "thana" }, { name: "Kotwali", kind: "thana" }, { name: "Bhaluka", kind: "upazila" }, { name: "Dhobaura", kind: "upazila" }, { name: "Fulbaria", kind: "upazila" }, { name: "Fulpur", kind: "upazila" }, { name: "Gafargaon", kind: "upazila" }, { name: "Gouripur", kind: "upazila" }, { name: "Haluaghat", kind: "upazila" }, { name: "Ishwarganj", kind: "upazila" }, { name: "Muktagachha", kind: "upazila" }, { name: "Mymensingh Sadar", kind: "upazila" }, { name: "Nandail", kind: "upazila" }, { name: "Tarakanda", kind: "upazila" }, { name: "Trishal", kind: "upazila" }] },
  { name: "Netrokona", division: "Mymensingh", areas: [{ name: "Atpara", kind: "upazila" }, { name: "Barhatta", kind: "upazila" }, { name: "Durgapur", kind: "upazila" }, { name: "Kalmakanda", kind: "upazila" }, { name: "Kendua", kind: "upazila" }, { name: "Khaliajuri", kind: "upazila" }, { name: "Madan", kind: "upazila" }, { name: "Mohanganj", kind: "upazila" }, { name: "Netrakona Sadar", kind: "upazila" }, { name: "Purbadhala", kind: "upazila" }] },
  { name: "Sherpur", division: "Mymensingh", areas: [{ name: "Jhenaigati", kind: "upazila" }, { name: "Nakla", kind: "upazila" }, { name: "Nalitabari", kind: "upazila" }, { name: "Sherpur Sadar", kind: "upazila" }, { name: "Sreebardi", kind: "upazila" }] },
];

// Block / sector / road suggestions for well-known planned areas,
// keyed by `${district}|${area}`. These are suggestions only — the
// form always allows free typing, and areas not listed here simply
// get plain text fields. Verified 2026-12-17 against open sources:
// - Mirpur sections 1-4, 6-15: https://en.wikipedia.org/wiki/Mirpur_Thana
// - Uttara sectors 1-18; East thana = sectors 1,2,4,6,8, West thana =
//   sectors 3,5,7,9-14: https://en.wikipedia.org/wiki/Uttara_Model_Town
//   and https://en.wikipedia.org/wiki/Uttara_East_Thana
// - Bashundhara R/A blocks A-L, M, N, P (Bhatara thana):
//   https://jcxbd.com/bashundhara-r-a-block-guide-blocks-a-to-n-for-home-buyers/
// - Dhanmondi numbered roads 1-32 + Satmasjid/Mirpur Road:
//   https://en.wikipedia.org/wiki/Dhanmondi
// - Mohammadpur blocks A-G and its named roads:
//   https://www.scorpionservices.net/pest-control-mohammadpur.html
// - Banasree blocks A-N (Rampura):
//   https://rbspropertybd.com/banasree-a-detailed-guide-to-one-of-dhakas-popular-residential-areas/
// - Aftabnagar blocks A-N (Badda): https://www.wikiwand.com/en/articles/Aftab_Nagar
// - Gulshan 1 / Gulshan 2, Banani main roads:
//   https://www.impt.bd/areas-gulshan-and-banani/
// - Halishahar Housing Estate blocks A, B, G, H, I, J, K, L, Z:
//   https://en.wikipedia.org/wiki/Halishahar_Thana
// - Sonadanga R/A 1st/2nd phase (Khulna): Khulna University Studies,
//   https://kus.ku.ac.bd/kustudies/article/download/307/453/529
export interface AreaSuggestions {
  block?: string[];
  road?: string[];
}

const letters = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let c = from.charCodeAt(0); c <= to.charCodeAt(0); c++) out.push(String.fromCharCode(c));
  return out;
};
const numbered = (prefix: string, nums: number[]): string[] => nums.map((n) => `${prefix} ${n}`);
const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const AREA_SUGGESTIONS: Record<string, AreaSuggestions> = {
  "Dhaka|Mirpur": {
    block: [...numbered("Section", [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]), "Mirpur DOHS"],
    road: ["Mirpur Road", "Begum Rokeya Sarani"],
  },
  "Dhaka|Pallabi": {
    block: [...numbered("Section", [11, 12, 13, 14]), "Pallabi Extension"],
  },
  "Dhaka|Uttara": { block: numbered("Sector", range(1, 18)) },
  "Dhaka|Uttara East": { block: numbered("Sector", [1, 2, 4, 6, 8]) },
  "Dhaka|Uttara West": { block: numbered("Sector", [3, 5, 7, 9, 10, 11, 12, 13, 14]) },
  "Dhaka|Turag": { block: [...numbered("Sector", [15, 16, 17, 18]), "Diabari"] },
  "Dhaka|Bhatara": {
    block: [...letters("A", "N"), "P"].map((b) => `Bashundhara R/A, Block ${b}`),
  },
  "Dhaka|Dhanmondi": {
    road: [...numbered("Road", range(1, 32)), "Satmasjid Road", "Mirpur Road"],
  },
  "Dhaka|Mohammadpur": {
    block: letters("A", "G").map((b) => `Block ${b}`),
    road: [
      "Tajmahal Road", "Noorjahan Road", "Asad Avenue", "Ring Road",
      "Humayun Road", "Salimullah Road", "Sher Shah Suri Road",
      "Shajahan Road", "Razia Sultana Road",
    ],
  },
  "Dhaka|Gulshan": {
    block: ["Gulshan 1", "Gulshan 2", "Baridhara", "Niketan"],
    road: ["Gulshan Avenue"],
  },
  "Dhaka|Banani": {
    road: ["Kemal Ataturk Avenue", ...numbered("Road", [11, 13, 17, 21, 27])],
  },
  "Dhaka|Badda": {
    block: letters("A", "N").map((b) => `Aftabnagar, Block ${b}`),
    road: ["Jahurul Islam Avenue", "Pragati Sarani"],
  },
  "Dhaka|Rampura": {
    block: [...letters("A", "N").map((b) => `Banasree, Block ${b}`), "South Banasree"],
    road: ["DIT Road", "Banasree Main Road"],
  },
  "Chattogram|Halishahar": {
    block: ["A", "B", "G", "H", "I", "J", "K", "L", "Z"].map((b) => `Block ${b}`),
  },
  "Khulna|Sonadanga": {
    block: ["Sonadanga R/A, 1st Phase", "Sonadanga R/A, 2nd Phase"],
  },
};

export function areaSuggestions(district: string, area: string): AreaSuggestions {
  return AREA_SUGGESTIONS[`${district}|${area}`] ?? {};
}
