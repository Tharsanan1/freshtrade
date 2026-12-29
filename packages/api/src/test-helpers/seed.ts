import type { D1Database } from '@cloudflare/workers-types';

export const SEED_TIMESTAMP = '2026-05-01T00:00:00Z';

export async function seedTestData(db: D1Database) {
  // Provinces (9)
  const provinces: [string, string, string | null, string | null][] = [
    ['prov_central', 'Central', 'මධ්‍යම', 'மத்திய'],
    ['prov_eastern', 'Eastern', 'නැගෙනහිර', 'கிழக்கு'],
    ['prov_north_central', 'North Central', 'උතුරු මැද', 'வட மத்திய'],
    ['prov_northern', 'Northern', 'උතුරු', 'வட'],
    ['prov_north_western', 'North Western', 'වයඹ', 'வட மேற்கு'],
    ['prov_sabaragamuwa', 'Sabaragamuwa', 'සබරගමුව', 'சபரகமுவா'],
    ['prov_southern', 'Southern', 'දකුණු', 'தெற்கு'],
    ['prov_uva', 'Uva', 'ඌව', 'ஊவா'],
    ['prov_western', 'Western', 'බස්නාහිර', 'மேல்'],
  ];
  for (const [id, nameEn, nameSi, nameTa] of provinces) {
    await db
      .prepare(
        `INSERT INTO provinces (id, name_en, name_si, name_ta, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(id, nameEn, nameSi, nameTa, SEED_TIMESTAMP, SEED_TIMESTAMP)
      .run();
  }

  // Districts (25)
  const districts: [string, string, string, string | null, string | null][] = [
    // Western
    ['dist_colombo', 'prov_western', 'Colombo', 'කොළඹ', 'கொழும்பு'],
    ['dist_gampaha', 'prov_western', 'Gampaha', null, null],
    ['dist_kalutara', 'prov_western', 'Kalutara', null, null],
    // Central
    ['dist_kandy', 'prov_central', 'Kandy', null, null],
    ['dist_matale', 'prov_central', 'Matale', null, null],
    ['dist_nuwara_eliya', 'prov_central', 'Nuwara Eliya', null, null],
    // Southern
    ['dist_galle', 'prov_southern', 'Galle', 'ගාල්ල', 'காலி'],
    ['dist_matara', 'prov_southern', 'Matara', null, null],
    ['dist_hambantota', 'prov_southern', 'Hambantota', null, null],
    // Northern
    ['dist_jaffna', 'prov_northern', 'Jaffna', 'යාපනය', 'யாழ்ப்பாணம்'],
    ['dist_kilinochchi', 'prov_northern', 'Kilinochchi', null, null],
    ['dist_mannar', 'prov_northern', 'Mannar', null, null],
    ['dist_mullaitivu', 'prov_northern', 'Mullaitivu', null, null],
    ['dist_vavuniya', 'prov_northern', 'Vavuniya', null, null],
    // Eastern
    ['dist_ampara', 'prov_eastern', 'Ampara', null, null],
    ['dist_batticaloa', 'prov_eastern', 'Batticaloa', null, null],
    ['dist_trincomalee', 'prov_eastern', 'Trincomalee', null, null],
    // North Western
    ['dist_kurunegala', 'prov_north_western', 'Kurunegala', null, null],
    ['dist_puttalam', 'prov_north_western', 'Puttalam', null, null],
    // North Central
    ['dist_anuradhapura', 'prov_north_central', 'Anuradhapura', null, null],
    ['dist_polonnaruwa', 'prov_north_central', 'Polonnaruwa', null, null],
    // Uva
    ['dist_badulla', 'prov_uva', 'Badulla', null, null],
    ['dist_monaragala', 'prov_uva', 'Monaragala', null, null],
    // Sabaragamuwa
    ['dist_kegalle', 'prov_sabaragamuwa', 'Kegalle', null, null],
    ['dist_ratnapura', 'prov_sabaragamuwa', 'Ratnapura', null, null],
  ];
  for (const [id, provId, nameEn, nameSi, nameTa] of districts) {
    await db
      .prepare(
        `INSERT INTO districts (id, province_id, name_en, name_si, name_ta, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, provId, nameEn, nameSi, nameTa, SEED_TIMESTAMP, SEED_TIMESTAMP)
      .run();
  }

  // DS Divisions
  await db
    .prepare(
      `INSERT INTO ds_divisions (id, official_code, district_id, name_en, name_si, name_ta, centroid_lat, centroid_lng, geometry_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'ds_colombo',
      'C-01',
      'dist_colombo',
      'Colombo',
      'කොළඹ',
      'கொழும்பு',
      6.9271,
      79.8612,
      'v1',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();
  await db
    .prepare(
      `INSERT INTO ds_divisions (id, official_code, district_id, name_en, name_si, name_ta, centroid_lat, centroid_lng, geometry_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'ds_colombo_thimbirigasyaya',
      'C-02',
      'dist_colombo',
      'Thimbirigasyaya',
      'තිම්බිරිගස්යාය',
      'திம்பிரிகசயா',
      6.889,
      79.87,
      'v1',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();
  await db
    .prepare(
      `INSERT INTO ds_divisions (id, official_code, district_id, name_en, name_si, name_ta, centroid_lat, centroid_lng, geometry_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'ds_galle',
      'G-01',
      'dist_galle',
      'Galle Four Gravets',
      'ගාල්ල නගර සීමාව',
      'காலி நகரம்',
      6.0329,
      80.2168,
      'v1',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();
  await db
    .prepare(
      `INSERT INTO ds_divisions (id, official_code, district_id, name_en, name_si, name_ta, centroid_lat, centroid_lng, geometry_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'ds_jaffna',
      'J-01',
      'dist_jaffna',
      'Jaffna',
      'යාපනය',
      'யாழ்ப்பாணம்',
      9.6615,
      80.0255,
      'v1',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Parent products (not selectable for listings; have children)
  const parentProducts: [string, string, string, string, string, string, string][] = [
    ['prod_rice', 'rice', 'Rice', 'සහල්', 'அரிசி', 'kg', 'grains'],
    ['prod_coconut', 'coconut', 'Coconut', 'පොල්', 'தேங்காய்', 'piece', 'fruits'],
    ['prod_banana', 'banana', 'Banana', 'කෙසෙල්', 'வாழை', 'kg', 'fruits'],
    ['prod_mango', 'mango', 'Mango', 'අඹ', 'மா', 'kg', 'fruits'],
    ['prod_chillies', 'chillies', 'Chillies', 'මිරිස්', 'மிளகாய்', 'kg', 'spices'],
    ['prod_brinjal', 'brinjal', 'Brinjal / Eggplant', 'වම්බටු', 'கத்தரிக்காய்', 'kg', 'vegetables'],
    ['prod_okra', 'okra', 'Okra', 'බණ්ඩක්කා', 'வெண்டைக்காய்', 'kg', 'vegetables'],
    ['prod_bitter_gourd', 'bitter-gourd', 'Bitter Gourd', 'කරවිල', 'பாகற்காய்', 'kg', 'vegetables'],
    ['prod_pumpkin', 'pumpkin', 'Pumpkin', 'වට්ටක්කා', 'பூசணி', 'kg', 'vegetables'],
    ['prod_snake_gourd', 'snake-gourd', 'Snake Gourd', 'පතෝල', 'புடலங்காய்', 'kg', 'vegetables'],
    ['prod_drumstick', 'drumstick', 'Drumstick', 'මුරුංගා', 'முருங்கைக்காய்', 'kg', 'vegetables'],
    ['prod_papaya', 'papaya', 'Papaya', 'ගස්ලබු', 'பப்பாளி', 'kg', 'fruits'],
    ['prod_pineapple', 'pineapple', 'Pineapple', 'අන්නාසි', 'அன்னாசி', 'kg', 'fruits'],
  ];
  for (const [id, slug, nameEn, nameSi, nameTa, unit, category] of parentProducts) {
    await db
      .prepare(
        `INSERT INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        slug,
        null,
        nameEn,
        nameSi,
        nameTa,
        unit,
        category,
        'active',
        SEED_TIMESTAMP,
        SEED_TIMESTAMP
      )
      .run();
  }

  // Leaf products (children of parents; selectable for listings)
  const leafProducts: [string, string, string, string, string, string, string, string][] = [
    // Rice varieties
    ['prod_rice_samba', 'samba', 'prod_rice', 'Samba', 'සම්බා', 'சம்பா', 'kg', 'grains'],
    ['prod_rice_nadu', 'nadu', 'prod_rice', 'Nadu', 'නාඩු', 'நாடு', 'kg', 'grains'],
    ['prod_rice_kekulu', 'kekulu', 'prod_rice', 'Kekulu', 'කැකුළු', 'கெகுலு', 'kg', 'grains'],
    [
      'prod_rice_suwandal',
      'suwandal',
      'prod_rice',
      'Suwandal',
      'සුවඳැල්',
      'சுவந்தல்',
      'kg',
      'grains',
    ],
    [
      'prod_rice_pachchaperumal',
      'pachchaperumal',
      'prod_rice',
      'Pachchaperumal',
      'පච්චපෙරුමල්',
      'பச்சைபெருமாள்',
      'kg',
      'grains',
    ],
    [
      'prod_rice_kalu_heenati',
      'kalu-heenati',
      'prod_rice',
      'Kalu Heenati',
      'කළු හීනටි',
      'கலு ஹீனாட்டி',
      'kg',
      'grains',
    ],
    [
      'prod_rice_keeri_samba',
      'keeri-samba',
      'prod_rice',
      'Keeri Samba',
      'කීරි සම්බා',
      'கீரி சம்பா',
      'kg',
      'grains',
    ],
    // Coconut varieties
    [
      'prod_coconut_sl_tall',
      'sl-tall',
      'prod_coconut',
      'Sri Lanka Tall',
      'ශ්‍රී ලංකා උස පොල්',
      'இலங்கை உயரம் தேங்காய்',
      'piece',
      'fruits',
    ],
    [
      'prod_coconut_thambili',
      'thambili',
      'prod_coconut',
      'King Coconut (Thambili)',
      'තැඹිලි',
      'இளநீர்',
      'piece',
      'fruits',
    ],
    [
      'prod_coconut_dwarf_green',
      'dwarf-green',
      'prod_coconut',
      'Dwarf Green',
      'කොට පොල්',
      'குள்ள பச்சை தேங்காய்',
      'piece',
      'fruits',
    ],
    [
      'prod_coconut_red_dwarf',
      'red-dwarf',
      'prod_coconut',
      'Red Dwarf',
      'රතු කොට පොල්',
      'சிவப்பு குள்ள தேங்காய்',
      'piece',
      'fruits',
    ],
    // Banana varieties
    ['prod_banana_ambul', 'ambul', 'prod_banana', 'Ambul', 'ඇඹුල්', 'எம்புள்', 'kg', 'fruits'],
    [
      'prod_banana_kolikuttu',
      'kolikuttu',
      'prod_banana',
      'Kolikuttu',
      'කොලිකුට්ටු',
      'கொலிகுட்டு',
      'kg',
      'fruits',
    ],
    ['prod_banana_seeni', 'seeni', 'prod_banana', 'Seeni', 'සීනි', 'சீனி', 'kg', 'fruits'],
    [
      'prod_banana_anamalu',
      'anamalu',
      'prod_banana',
      'Anamalu',
      'ආනමාලු',
      'ஆனமாலு',
      'kg',
      'fruits',
    ],
    [
      'prod_banana_rath_kesel',
      'rath-kesel',
      'prod_banana',
      'Rath Kesel',
      'රත් කෙසෙල්',
      'ரத கேசல்',
      'kg',
      'fruits',
    ],
    [
      'prod_banana_alu_kesel',
      'alu-kesel',
      'prod_banana',
      'Alu Kesel (Ash Plantain)',
      'අළු කෙසෙල්',
      'அலு கேசல்',
      'kg',
      'fruits',
    ],
    // Mango varieties
    [
      'prod_mango_karthacolomban',
      'karthacolomban',
      'prod_mango',
      'Karthacolomban',
      'කරතකොළොඹන්',
      'கருத்த கொழும்பான்',
      'kg',
      'fruits',
    ],
    [
      'prod_mango_willard',
      'willard',
      'prod_mango',
      'Willard',
      'විලාඩ්',
      'வில்லார்ட்',
      'kg',
      'fruits',
    ],
    [
      'prod_mango_vellai_colomban',
      'vellai-colomban',
      'prod_mango',
      'Vellai Colomban',
      'වැල්ලෙයි කොළොඹන්',
      'வெள்ளை கொழும்பான்',
      'kg',
      'fruits',
    ],
    [
      'prod_mango_ambalavi',
      'ambalavi',
      'prod_mango',
      'Ambalavi',
      'අම්බලවි',
      'அம்பலவி',
      'kg',
      'fruits',
    ],
    [
      'prod_mango_betti_amba',
      'betti-amba',
      'prod_mango',
      'Betti Amba',
      'පෙට්ටි අඹ',
      'பெட்டி அம்பா',
      'kg',
      'fruits',
    ],
    [
      'prod_mango_gira_amba',
      'gira-amba',
      'prod_mango',
      'Gira Amba',
      'ගිරා අඹ',
      'கிரா அம்பா',
      'kg',
      'fruits',
    ],
    // Chilli varieties
    ['prod_chillies_mi1', 'mi-1', 'prod_chillies', 'MI-1', 'MI-1', 'MI-1', 'kg', 'spices'],
    ['prod_chillies_mi2', 'mi-2', 'prod_chillies', 'MI-2', 'MI-2', 'MI-2', 'kg', 'spices'],
    ['prod_chillies_ka2', 'ka-2', 'prod_chillies', 'KA-2', 'KA-2', 'KA-2', 'kg', 'spices'],
    [
      'prod_chillies_mi_hot',
      'mi-hot',
      'prod_chillies',
      'MI-Hot',
      'MI-හොට්',
      'MI-ஹாட்',
      'kg',
      'spices',
    ],
    [
      'prod_chillies_arunalu',
      'arunalu',
      'prod_chillies',
      'Arunalu',
      'අරුණලු',
      'அருணாலு',
      'kg',
      'spices',
    ],
    // Brinjal varieties
    [
      'prod_brinjal_anjalee',
      'anjalee',
      'prod_brinjal',
      'Anjalee',
      'අංජලී',
      'அஞ்சலீ',
      'kg',
      'vegetables',
    ],
    [
      'prod_brinjal_amanda',
      'amanda',
      'prod_brinjal',
      'Amanda',
      'අමන්දා',
      'அமண்டா',
      'kg',
      'vegetables',
    ],
    [
      'prod_brinjal_plastic_batu',
      'plastic-batu',
      'prod_brinjal',
      'Plastic Batu',
      'ප්ලාස්ටික් බටු',
      'பிளாஸ்டிக் பத்து',
      'kg',
      'vegetables',
    ],
    [
      'prod_brinjal_thinnaweli_purple',
      'thinnaweli-purple',
      'prod_brinjal',
      'Thinnaweli Purple',
      'තින්නවෙලි දම් බටු',
      'தின்னவெலி பர்பிள்',
      'kg',
      'vegetables',
    ],
    // Okra varieties
    ['prod_okra_mi5', 'mi-5', 'prod_okra', 'MI-5', 'MI-5', 'MI-5', 'kg', 'vegetables'],
    ['prod_okra_haritha', 'haritha', 'prod_okra', 'Haritha', 'හරිතා', 'ஹரிதா', 'kg', 'vegetables'],
    ['prod_okra_okh1', 'okh-1', 'prod_okra', 'OKH-1', 'OKH-1', 'OKH-1', 'kg', 'vegetables'],
    [
      'prod_okra_rathu_bandakka',
      'rathu-bandakka',
      'prod_okra',
      'Rathu Bandakka',
      'රතු බණ්ඩක්කා',
      'ரது பண்டக்கா',
      'kg',
      'vegetables',
    ],
    // Bitter Gourd varieties
    [
      'prod_bitter_gourd_mathale_green',
      'mathale-green',
      'prod_bitter_gourd',
      'Mathale Green',
      'මාතලේ කොළ කරවිල',
      'மாத்தளை பச்சை பாகற்காய்',
      'kg',
      'vegetables',
    ],
    [
      'prod_bitter_gourd_mc43',
      'mc-43',
      'prod_bitter_gourd',
      'MC 43',
      'MC 43',
      'MC 43',
      'kg',
      'vegetables',
    ],
    [
      'prod_bitter_gourd_neerogi',
      'neerogi',
      'prod_bitter_gourd',
      'Neerogi',
      'නීරෝගි',
      'நீரோகி',
      'kg',
      'vegetables',
    ],
    [
      'prod_bitter_gourd_katu',
      'katu',
      'prod_bitter_gourd',
      'Katu Karavila',
      'කටු කරවිල',
      'கட்டு பாகற்காய்',
      'kg',
      'vegetables',
    ],
    // Pumpkin varieties
    [
      'prod_pumpkin_arjuna',
      'arjuna',
      'prod_pumpkin',
      'Arjuna',
      'අර්ජුන',
      'அருஜுனா',
      'kg',
      'vegetables',
    ],
    [
      'prod_pumpkin_ruhunu',
      'ruhunu',
      'prod_pumpkin',
      'ANK Ruhunu',
      'රුහුණු',
      'ருஹுணு',
      'kg',
      'vegetables',
    ],
    ['prod_pumpkin_lanka', 'lanka', 'prod_pumpkin', 'Lanka', 'ලංකා', 'லங்கா', 'kg', 'vegetables'],
    [
      'prod_pumpkin_butternut',
      'butternut',
      'prod_pumpkin',
      'Butternut',
      'බටර්නට්',
      'பட்ர்நட்',
      'kg',
      'vegetables',
    ],
    // Snake Gourd varieties
    [
      'prod_snake_gourd_ta2',
      'ta-2',
      'prod_snake_gourd',
      'TA-2',
      'TA-2',
      'TA-2',
      'kg',
      'vegetables',
    ],
    [
      'prod_snake_gourd_thinnaweli',
      'thinnaweli',
      'prod_snake_gourd',
      'Thinnaweli',
      'තින්නවෙලි',
      'தின்னவெலி',
      'kg',
      'vegetables',
    ],
    // Drumstick varieties
    [
      'prod_drumstick_jaffna',
      'jaffna',
      'prod_drumstick',
      'Jaffna (Yazhpanam)',
      'යාපනය',
      'யாழ்ப்பாணம்',
      'kg',
      'vegetables',
    ],
    // Papaya varieties
    [
      'prod_papaya_red_lady',
      'red-lady',
      'prod_papaya',
      'Red Lady',
      'රෙඩ් ලේඩි',
      'ரெட் லேடி',
      'kg',
      'fruits',
    ],
    ['prod_papaya_rathna', 'rathna', 'prod_papaya', 'Rathna', 'රත්න', 'ரத்னா', 'kg', 'fruits'],
    [
      'prod_papaya_horana',
      'horana',
      'prod_papaya',
      'Horana Hybrid',
      'හොරණ',
      'ஹொறனா',
      'kg',
      'fruits',
    ],
    // Pineapple varieties
    [
      'prod_pineapple_mauritius',
      'mauritius',
      'prod_pineapple',
      'Mauritius',
      'මොරிஸியස්',
      'மொரிசியஸ்',
      'kg',
      'fruits',
    ],
    ['prod_pineapple_kew', 'kew', 'prod_pineapple', 'Kew', 'කූ', 'கூ', 'kg', 'fruits'],
    ['prod_pineapple_md2', 'md-2', 'prod_pineapple', 'MD 2', 'MD 2', 'MD 2', 'kg', 'fruits'],
  ];
  for (const [id, slug, parentId, nameEn, nameSi, nameTa, unit, category] of leafProducts) {
    await db
      .prepare(
        `INSERT INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        slug,
        parentId,
        nameEn,
        nameSi,
        nameTa,
        unit,
        category,
        'active',
        SEED_TIMESTAMP,
        SEED_TIMESTAMP
      )
      .run();
  }

  // Flat products (no parent, no children; selectable directly)
  const flatProducts: [string, string, string, string, string, string, string][] = [
    ['prod_carrot', 'carrot', 'Carrot', 'කැරට්', 'கேரட்', 'kg', 'vegetables'],
    ['prod_leek', 'leek', 'Leek', 'ලීක්ස්', 'லீக்ஸ்', 'kg', 'vegetables'],
    ['prod_cabbage', 'cabbage', 'Cabbage', 'ගෝවා', 'முட்டைக்கோஸ்', 'kg', 'vegetables'],
    [
      'prod_cauliflower',
      'cauliflower',
      'Cauliflower',
      'ගෝවා මල්',
      'காலிஃபிளவர்',
      'kg',
      'vegetables',
    ],
    ['prod_beetroot', 'beetroot', 'Beetroot', 'බීට්‍රූට්', 'பீட்ரூட்', 'kg', 'vegetables'],
    ['prod_beans', 'beans', 'Beans', 'බෝංචි', 'பீன்ஸ்', 'kg', 'vegetables'],
    ['prod_avocado', 'avocado', 'Avocado', 'අලිගැටපේර', 'வெண்ணெய் பழம்', 'kg', 'fruits'],
    ['prod_rambutan', 'rambutan', 'Rambutan', 'රඹුටන්', 'ரம்புட்டான்', 'kg', 'fruits'],
    ['prod_mangosteen', 'mangosteen', 'Mangosteen', 'මංගුස්', 'மங்குஸ்தான்', 'kg', 'fruits'],
    ['prod_jackfruit', 'jackfruit', 'Jackfruit', 'කොස්', 'பலா', 'kg', 'fruits'],
    ['prod_wood_apple', 'wood-apple', 'Wood Apple', 'දිවුල්', 'விளாம்பழம்', 'kg', 'fruits'],
    ['prod_gotu_kola', 'gotu-kola', 'Gotu Kola', 'ගොටුකොළ', 'வல்லாரை', 'kg', 'vegetables'],
    ['prod_tomato', 'tomato', 'Tomato', 'තක්කාලි', 'தக்காளி', 'kg', 'vegetables'],
    ['prod_red_onion', 'red-onion', 'Red Onion', 'රතු ළූණු', 'சின்ன வெங்காயம்', 'kg', 'vegetables'],
    [
      'prod_big_onion',
      'big-onion',
      'Big Onion',
      'ලොකු ළූණු',
      'பெரிய வெங்காயம்',
      'kg',
      'vegetables',
    ],
    ['prod_potato', 'potato', 'Potato', 'අල', 'உருளைக்கிழங்கு', 'kg', 'vegetables'],
  ];
  for (const [id, slug, nameEn, nameSi, nameTa, unit, category] of flatProducts) {
    await db
      .prepare(
        `INSERT INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        slug,
        null,
        nameEn,
        nameSi,
        nameTa,
        unit,
        category,
        'active',
        SEED_TIMESTAMP,
        SEED_TIMESTAMP
      )
      .run();
  }

  // Product aliases
  const productAliases: [string, string, string, string][] = [
    ['alias_coconut_1', 'prod_coconut', 'pol', 'si'],
    ['alias_rice_1', 'prod_rice', 'sahal', 'si'],
    ['alias_rice_keeri_1', 'prod_rice_keeri_samba', 'kirisamba', 'en'],
    ['alias_rice_keeri_2', 'prod_rice_keeri_samba', 'keerisamba', 'en'],
    ['alias_tomato_1', 'prod_tomato', 'thakkali', 'si'],
    ['alias_red_onion_1', 'prod_red_onion', 'rathu lunu', 'si'],
    ['alias_potato_1', 'prod_potato', 'ala', 'si'],
  ];
  for (const [id, productId, alias, language] of productAliases) {
    await db
      .prepare(
        `INSERT INTO product_aliases (id, product_id, alias, language, created_at) VALUES (?, ?, ?, ?, ?)`
      )
      .bind(id, productId, alias, language, SEED_TIMESTAMP)
      .run();
  }

  // Users
  await db
    .prepare(
      `INSERT INTO users (id, email, display_name, preferred_language, marketplace_email_visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'user_seller',
      'seller@example.com',
      'Test Seller',
      'en',
      1,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();
  await db
    .prepare(
      `INSERT INTO users (id, email, display_name, preferred_language, marketplace_email_visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind('user_buyer', 'buyer@example.com', 'Test Buyer', 'en', 1, SEED_TIMESTAMP, SEED_TIMESTAMP)
    .run();
  await db
    .prepare(
      `INSERT INTO users (id, email, display_name, preferred_language, marketplace_email_visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'user_transporter',
      'transporter@example.com',
      'Test Transporter',
      'en',
      1,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // User contact methods
  await db
    .prepare(
      `INSERT INTO user_contact_methods (id, user_id, kind, label, value, marketplace_visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'contact_seller_phone',
      'user_seller',
      'phone',
      'Mobile',
      '+94771234567',
      1,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();
  await db
    .prepare(
      `INSERT INTO user_contact_methods (id, user_id, kind, label, value, marketplace_visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'contact_buyer_phone',
      'user_buyer',
      'phone',
      'Mobile',
      '+94777654321',
      1,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();
  await db
    .prepare(
      `INSERT INTO user_contact_methods (id, user_id, kind, label, value, marketplace_visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'contact_transporter_phone',
      'user_transporter',
      'phone',
      'Mobile',
      '+94779998888',
      1,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Sell offer: King Coconut (Thambili) at Rs. 10 (1000 cents), 100 pieces
  await db
    .prepare(
      `INSERT INTO sell_offers (id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'offer_coconut_1',
      'user_seller',
      'prod_coconut_thambili',
      'Fresh King Coconuts',
      100,
      'piece',
      1000,
      '2026-06-01',
      '2026-06-10',
      'ds_galle',
      'Can deliver nearby',
      'published',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Delivery DS for sell offer
  await db
    .prepare(
      `INSERT INTO sell_offer_delivery_ds (offer_id, ds_division_id, created_at) VALUES (?, ?, ?)`
    )
    .bind('offer_coconut_1', 'ds_colombo', SEED_TIMESTAMP)
    .run();

  // Buy request: King Coconut (Thambili) at Rs. 8 (800 cents), 20 pieces
  await db
    .prepare(
      `INSERT INTO buy_requests (id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'request_coconut_1',
      'user_buyer',
      'prod_coconut_thambili',
      'Need King Coconuts',
      20,
      'piece',
      800,
      '2026-06-02',
      '2026-06-05',
      'Can collect from Colombo',
      'published',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Buy request: King Coconut (Thambili) at Rs. 11 (1100 cents), 20 pieces
  await db
    .prepare(
      `INSERT INTO buy_requests (id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'request_coconut_2',
      'user_buyer',
      'prod_coconut_thambili',
      'Need more King Coconuts',
      20,
      'piece',
      1100,
      '2026-06-01',
      '2026-06-10',
      'Can collect',
      'published',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Collection DS for buy requests
  await db
    .prepare(
      `INSERT INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES (?, ?, ?)`
    )
    .bind('request_coconut_1', 'ds_colombo', SEED_TIMESTAMP)
    .run();
  await db
    .prepare(
      `INSERT INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES (?, ?, ?)`
    )
    .bind('request_coconut_2', 'ds_colombo_thimbirigasyaya', SEED_TIMESTAMP)
    .run();

  // Transport service: connecting Galle to Colombo
  await db
    .prepare(
      `INSERT INTO transport_services (id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'transport_galle_colombo',
      'user_transporter',
      'Galle to Colombo route',
      'date_range',
      '2026-01-01',
      '2026-12-31',
      null,
      'one_way',
      'Small lorry available',
      'published',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Sell offer: King Coconut (Thambili) at Rs. 9 (900 cents), 50 pieces, origin Galle only (no delivery)
  await db
    .prepare(
      `INSERT INTO sell_offers (id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'offer_coconut_2',
      'user_seller',
      'prod_coconut_thambili',
      'King Coconuts from Galle only',
      50,
      'piece',
      900,
      '2026-06-01',
      '2026-06-10',
      'ds_galle',
      'Pickup from Galle only',
      'published',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Sell offer: Samba rice at Rs. 50 (5000 cents), 100 kg
  await db
    .prepare(
      `INSERT INTO sell_offers (id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'offer_rice_1',
      'user_seller',
      'prod_rice_samba',
      'Samba rice for sale',
      100,
      'kg',
      5000,
      '2026-06-01',
      '2026-06-10',
      'ds_jaffna',
      'Pickup from Jaffna',
      'published',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Buy request: Samba rice at Rs. 40 (4000 cents), 10 kg
  await db
    .prepare(
      `INSERT INTO buy_requests (id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'request_rice_1',
      'user_buyer',
      'prod_rice_samba',
      'Need Samba rice',
      10,
      'kg',
      4000,
      '2026-06-01',
      '2026-06-10',
      'Can collect from Jaffna',
      'published',
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
      SEED_TIMESTAMP
    )
    .run();

  // Collection DS for rice buy request
  await db
    .prepare(
      `INSERT INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES (?, ?, ?)`
    )
    .bind('request_rice_1', 'ds_jaffna', SEED_TIMESTAMP)
    .run();

  // Transport service pickup/dropoff DS
  await db
    .prepare(
      `INSERT INTO transport_service_pickup_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)`
    )
    .bind('transport_galle_colombo', 'ds_galle', SEED_TIMESTAMP)
    .run();
  await db
    .prepare(
      `INSERT INTO transport_service_dropoff_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)`
    )
    .bind('transport_galle_colombo', 'ds_colombo', SEED_TIMESTAMP)
    .run();
}

export async function clearTestData(db: D1Database) {
  const tables = [
    'trade_ratings',
    'trade_deals',
    'transport_service_via_ds',
    'transport_service_dropoff_ds',
    'transport_service_pickup_ds',
    'transport_services',
    'buyer_request_products',
    'buy_request_collection_ds',
    'buy_requests',
    'sell_offer_delivery_ds',
    'sell_offers',
    'product_aliases',
    'products',
    'user_contact_methods',
    'sessions',
    'contact_reveals',
    'ds_divisions',
    'districts',
    'provinces',
    'users',
  ];
  for (const table of tables) {
    await db.prepare(`DELETE FROM ${table}`).run();
  }
}
