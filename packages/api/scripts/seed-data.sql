-- Deterministic seed data for local D1 development and tests
-- Safe to run repeatedly (uses INSERT OR IGNORE INTO)

-- ==================== PRODUCTS (Hierarchical: Parents + Children + Flat) ====================

-- Parent products (have children; not selectable for listings)
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_rice', 'rice', NULL, 'Rice', 'සහල්', 'அரிசி', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_coconut', 'coconut', NULL, 'Coconut', 'පොල්', 'தேங்காய்', 'piece', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_banana', 'banana', NULL, 'Banana', 'කෙසෙල්', 'வாழை', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_mango', 'mango', NULL, 'Mango', 'අඹ', 'மா', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_chillies', 'chillies', NULL, 'Chillies', 'මිරිස්', 'மிளகாய்', 'kg', 'spices', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_brinjal', 'brinjal', NULL, 'Brinjal / Eggplant', 'වම්බටු', 'கத்தரிக்காய்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_okra', 'okra', NULL, 'Okra', 'බණ්ඩක්කා', 'வெண்டைக்காய்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_bitter_gourd', 'bitter-gourd', NULL, 'Bitter Gourd', 'කරවිල', 'பாகற்காய்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_pumpkin', 'pumpkin', NULL, 'Pumpkin', 'වට්ටක්කා', 'பூசணி', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_snake_gourd', 'snake-gourd', NULL, 'Snake Gourd', 'පතෝල', 'புடலங்காய்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_drumstick', 'drumstick', NULL, 'Drumstick', 'මුරුංගා', 'முருங்கைக்காய்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_papaya', 'papaya', NULL, 'Papaya', 'ගස්ලබු', 'பப்பாளி', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_pineapple', 'pineapple', NULL, 'Pineapple', 'අන්නාසි', 'அன்னாசி', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Rice varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_rice_samba', 'samba', 'prod_rice', 'Samba', 'සම්බා', 'சம்பா', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_rice_nadu', 'nadu', 'prod_rice', 'Nadu', 'නාඩු', 'நாடு', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_rice_kekulu', 'kekulu', 'prod_rice', 'Kekulu', 'කැකුළු', 'கெகுலு', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_rice_suwandal', 'suwandal', 'prod_rice', 'Suwandal', 'සුවඳැල්', 'சுவந்தல்', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_rice_pachchaperumal', 'pachchaperumal', 'prod_rice', 'Pachchaperumal', 'පච්චපෙරුමල්', 'பச்சைபெருமாள்', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_rice_kalu_heenati', 'kalu-heenati', 'prod_rice', 'Kalu Heenati', 'කළු හීනටි', 'கலு ஹீனாட்டி', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_rice_keeri_samba', 'keeri-samba', 'prod_rice', 'Keeri Samba', 'කීරි සම්බා', 'கீரி சம்பா', 'kg', 'grains', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Coconut varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_coconut_sl_tall', 'sl-tall', 'prod_coconut', 'Sri Lanka Tall', 'ශ්‍රී ලංකා උස පොල්', 'இலங்கை உயரம் தேங்காய்', 'piece', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_coconut_thambili', 'thambili', 'prod_coconut', 'King Coconut (Thambili)', 'තැඹිලි', 'இளநீர்', 'piece', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_coconut_dwarf_green', 'dwarf-green', 'prod_coconut', 'Dwarf Green', 'කොට පොල්', 'குள்ள பச்சை தேங்காய்', 'piece', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_coconut_red_dwarf', 'red-dwarf', 'prod_coconut', 'Red Dwarf', 'රතු කොට පොල්', 'சிவப்பு குள்ள தேங்காய்', 'piece', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Banana varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_banana_ambul', 'ambul', 'prod_banana', 'Ambul', 'ඇඹුල්', 'எம்புள்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_banana_kolikuttu', 'kolikuttu', 'prod_banana', 'Kolikuttu', 'කොලිකුට්ටු', 'கொலிகுட்டு', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_banana_seeni', 'seeni', 'prod_banana', 'Seeni', 'සීනි', 'சீனி', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_banana_anamalu', 'anamalu', 'prod_banana', 'Anamalu', 'ආනමාලු', 'ஆனமாலு', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_banana_rath_kesel', 'rath-kesel', 'prod_banana', 'Rath Kesel', 'රත් කෙසෙල්', 'ரத கேசல்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_banana_alu_kesel', 'alu-kesel', 'prod_banana', 'Alu Kesel (Ash Plantain)', 'අළු කෙසෙල්', 'அலு கேசல்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Mango varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_mango_karthacolomban', 'karthacolomban', 'prod_mango', 'Karthacolomban', 'කරතකොළොඹන්', 'கருத்த கொழும்பான்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_mango_willard', 'willard', 'prod_mango', 'Willard', 'විලාඩ්', 'வில்லார்ட்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_mango_vellai_colomban', 'vellai-colomban', 'prod_mango', 'Vellai Colomban', 'වැල්ලෙයි කොළොඹන්', 'வெள்ளை கொழும்பான்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_mango_ambalavi', 'ambalavi', 'prod_mango', 'Ambalavi', 'අම්බලවි', 'அம்பலவி', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_mango_betti_amba', 'betti-amba', 'prod_mango', 'Betti Amba', 'පෙට්ටි අඹ', 'பெட்டி அம்பா', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_mango_gira_amba', 'gira-amba', 'prod_mango', 'Gira Amba', 'ගිරා අඹ', 'கிரா அம்பா', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Chilli varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_chillies_mi1', 'mi-1', 'prod_chillies', 'MI-1', 'MI-1', 'MI-1', 'kg', 'spices', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_chillies_mi2', 'mi-2', 'prod_chillies', 'MI-2', 'MI-2', 'MI-2', 'kg', 'spices', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_chillies_ka2', 'ka-2', 'prod_chillies', 'KA-2', 'KA-2', 'KA-2', 'kg', 'spices', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_chillies_mi_hot', 'mi-hot', 'prod_chillies', 'MI-Hot', 'MI-හොට්', 'MI-ஹாட்', 'kg', 'spices', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_chillies_arunalu', 'arunalu', 'prod_chillies', 'Arunalu', 'අරුණලු', 'அருணாலு', 'kg', 'spices', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Brinjal varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_brinjal_anjalee', 'anjalee', 'prod_brinjal', 'Anjalee', 'අංජලී', 'அஞ்சலீ', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_brinjal_amanda', 'amanda', 'prod_brinjal', 'Amanda', 'අමන්දා', 'அமண்டா', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_brinjal_plastic_batu', 'plastic-batu', 'prod_brinjal', 'Plastic Batu', 'ප්ලාස්ටික් බටු', 'பிளாஸ்டிக் பத்து', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_brinjal_thinnaweli_purple', 'thinnaweli-purple', 'prod_brinjal', 'Thinnaweli Purple', 'තින්නවෙලි දම් බටු', 'தின்னவெலி பர்பிள்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Okra varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_okra_mi5', 'mi-5', 'prod_okra', 'MI-5', 'MI-5', 'MI-5', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_okra_haritha', 'haritha', 'prod_okra', 'Haritha', 'හරිතා', 'ஹரிதா', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_okra_okh1', 'okh-1', 'prod_okra', 'OKH-1', 'OKH-1', 'OKH-1', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_okra_rathu_bandakka', 'rathu-bandakka', 'prod_okra', 'Rathu Bandakka', 'රතු බණ්ඩක්කා', 'ரது பண்டக்கா', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Bitter Gourd varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_bitter_gourd_mathale_green', 'mathale-green', 'prod_bitter_gourd', 'Mathale Green', 'මාතලේ කොළ කරවිල', 'மாத்தளை பச்சை பாகற்காய்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_bitter_gourd_mc43', 'mc-43', 'prod_bitter_gourd', 'MC 43', 'MC 43', 'MC 43', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_bitter_gourd_neerogi', 'neerogi', 'prod_bitter_gourd', 'Neerogi', 'නීරෝගි', 'நீரோகி', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_bitter_gourd_katu', 'katu', 'prod_bitter_gourd', 'Katu Karavila', 'කටු කරවිල', 'கட்டு பாகற்காய்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Pumpkin varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_pumpkin_arjuna', 'arjuna', 'prod_pumpkin', 'Arjuna', 'අර්ජුන', 'அருஜுனா', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_pumpkin_ruhunu', 'ruhunu', 'prod_pumpkin', 'ANK Ruhunu', 'රුහුණු', 'ருஹுணு', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_pumpkin_lanka', 'lanka', 'prod_pumpkin', 'Lanka', 'ලංකා', 'லங்கா', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_pumpkin_butternut', 'butternut', 'prod_pumpkin', 'Butternut', 'බටර්නට්', 'பட்ர்நட்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Snake Gourd varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_snake_gourd_ta2', 'ta-2', 'prod_snake_gourd', 'TA-2', 'TA-2', 'TA-2', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_snake_gourd_thinnaweli', 'thinnaweli', 'prod_snake_gourd', 'Thinnaweli', 'තින්නවෙලි', 'தின்னவெலி', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Drumstick varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_drumstick_jaffna', 'jaffna', 'prod_drumstick', 'Jaffna (Yazhpanam)', 'යාපනය', 'யாழ்ப்பாணம்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Papaya varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_papaya_red_lady', 'red-lady', 'prod_papaya', 'Red Lady', 'රෙඩ් ලේඩි', 'ரெட் லேடி', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_papaya_rathna', 'rathna', 'prod_papaya', 'Rathna', 'රත්න', 'ரத்னா', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_papaya_horana', 'horana', 'prod_papaya', 'Horana Hybrid', 'හොරණ', 'ஹொறனா', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Pineapple varieties
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_pineapple_mauritius', 'mauritius', 'prod_pineapple', 'Mauritius', 'මොරிஸியස්', 'மொரிசியஸ்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_pineapple_kew', 'kew', 'prod_pineapple', 'Kew', 'කූ', 'கூ', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_pineapple_md2', 'md-2', 'prod_pineapple', 'MD 2', 'MD 2', 'MD 2', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Flat products (no varieties; selectable directly)
INSERT OR IGNORE INTO products (id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at) VALUES
('prod_carrot', 'carrot', NULL, 'Carrot', 'කැරට්', 'கேரட்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_leek', 'leek', NULL, 'Leek', 'ලීක්ස්', 'லீக்ஸ்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_cabbage', 'cabbage', NULL, 'Cabbage', 'ගෝවා', 'முட்டைக்கோஸ்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_cauliflower', 'cauliflower', NULL, 'Cauliflower', 'ගෝවා මල්', 'காலிஃபிளவர்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_beetroot', 'beetroot', NULL, 'Beetroot', 'බීට්‍රූට්', 'பீட்ரூட்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_beans', 'beans', NULL, 'Beans', 'බෝංචි', 'பீன்ஸ்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_avocado', 'avocado', NULL, 'Avocado', 'අලිගැටපේර', 'வெண்ணெய் பழம்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_rambutan', 'rambutan', NULL, 'Rambutan', 'රඹුටන්', 'ரம்புட்டான்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_mangosteen', 'mangosteen', NULL, 'Mangosteen', 'මංගුස්', 'மங்குஸ்தான்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_jackfruit', 'jackfruit', NULL, 'Jackfruit', 'කොස්', 'பலா', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_wood_apple', 'wood-apple', NULL, 'Wood Apple', 'දිවුල්', 'விளாம்பழம்', 'kg', 'fruits', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_gotu_kola', 'gotu-kola', NULL, 'Gotu Kola', 'ගොටුකොළ', 'வல்லாரை', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_tomato', 'tomato', NULL, 'Tomato', 'තක්කාලි', 'தக்காளி', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_red_onion', 'red-onion', NULL, 'Red Onion', 'රතු ළූණු', 'சின்ன வெங்காயம்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_big_onion', 'big-onion', NULL, 'Big Onion', 'ලොකු ළූණු', 'பெரிய வெங்காயம்', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prod_potato', 'potato', NULL, 'Potato', 'අල', 'உருளைக்கிழங்கு', 'kg', 'vegetables', 'active', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

INSERT OR IGNORE INTO product_aliases (id, product_id, alias, language, created_at) VALUES
('alias_coconut_1', 'prod_coconut', 'pol', 'si', '2026-05-01T00:00:00Z'),
('alias_rice_1', 'prod_rice', 'sahal', 'si', '2026-05-01T00:00:00Z'),
('alias_rice_keeri_1', 'prod_rice_keeri_samba', 'kirisamba', 'en', '2026-05-01T00:00:00Z'),
('alias_rice_keeri_2', 'prod_rice_keeri_samba', 'keerisamba', 'en', '2026-05-01T00:00:00Z'),
('alias_tomato_1', 'prod_tomato', 'thakkali', 'si', '2026-05-01T00:00:00Z'),
('alias_red_onion_1', 'prod_red_onion', 'rathu lunu', 'si', '2026-05-01T00:00:00Z'),
('alias_potato_1', 'prod_potato', 'ala', 'si', '2026-05-01T00:00:00Z');

-- Provinces (9)
INSERT OR IGNORE INTO provinces (id, name_en, name_si, name_ta, created_at, updated_at) VALUES
('prov_central', 'Central', 'මධ්‍යම', 'மத்திய', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_eastern', 'Eastern', 'නැගෙනහිර', 'கிழக்கு', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_north_central', 'North Central', 'උතුරු මැද', 'வட மத்திய', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_northern', 'Northern', 'උතුරු', 'வட', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_north_western', 'North Western', 'වයඹ', 'வட மேற்கு', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_sabaragamuwa', 'Sabaragamuwa', 'සබරගමුව', 'சபரகமுவா', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_southern', 'Southern', 'දකුණු', 'தெற்கு', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_uva', 'Uva', 'ඌව', 'ஊவா', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('prov_western', 'Western', 'බස්නාහිර', 'மேல்', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Districts (25)
INSERT OR IGNORE INTO districts (id, province_id, name_en, name_si, name_ta, created_at, updated_at) VALUES
-- Western
('dist_colombo', 'prov_western', 'Colombo', 'කොළඹ', 'கொழும்பு', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_gampaha', 'prov_western', 'Gampaha', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_kalutara', 'prov_western', 'Kalutara', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- Central
('dist_kandy', 'prov_central', 'Kandy', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_matale', 'prov_central', 'Matale', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_nuwara_eliya', 'prov_central', 'Nuwara Eliya', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- Southern
('dist_galle', 'prov_southern', 'Galle', 'ගාල්ල', 'காலி', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_matara', 'prov_southern', 'Matara', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_hambantota', 'prov_southern', 'Hambantota', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- Northern
('dist_jaffna', 'prov_northern', 'Jaffna', 'යාපනය', 'யாழ்ப்பாணம்', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_kilinochchi', 'prov_northern', 'Kilinochchi', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_mannar', 'prov_northern', 'Mannar', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_mullaitivu', 'prov_northern', 'Mullaitivu', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_vavuniya', 'prov_northern', 'Vavuniya', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- Eastern
('dist_ampara', 'prov_eastern', 'Ampara', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_batticaloa', 'prov_eastern', 'Batticaloa', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_trincomalee', 'prov_eastern', 'Trincomalee', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- North Western
('dist_kurunegala', 'prov_north_western', 'Kurunegala', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_puttalam', 'prov_north_western', 'Puttalam', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- North Central
('dist_anuradhapura', 'prov_north_central', 'Anuradhapura', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_polonnaruwa', 'prov_north_central', 'Polonnaruwa', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- Uva
('dist_badulla', 'prov_uva', 'Badulla', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_monaragala', 'prov_uva', 'Monaragala', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
-- Sabaragamuwa
('dist_kegalle', 'prov_sabaragamuwa', 'Kegalle', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('dist_ratnapura', 'prov_sabaragamuwa', 'Ratnapura', NULL, NULL, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

INSERT OR IGNORE INTO ds_divisions (id, official_code, district_id, name_en, name_si, name_ta, centroid_lat, centroid_lng, geometry_version, created_at, updated_at) VALUES
('ds_addalaichenai', NULL, 'dist_ampara', 'Addalaichenai', NULL, NULL, 7.26387, 81.81348, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_agalawatta', NULL, 'dist_kalutara', 'Agalawatta', NULL, NULL, 6.51589, 80.17373, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_akkaraipattu', NULL, 'dist_ampara', 'Akkaraipattu', NULL, NULL, 7.20961, 81.79217, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_akmeemana', NULL, 'dist_galle', 'Akmeemana', NULL, NULL, 6.05955, 80.28455, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_akurana', NULL, 'dist_kandy', 'Akurana', NULL, NULL, 7.39157, 80.61805, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_akuressa', NULL, 'dist_matara', 'Akuressa', NULL, NULL, 6.13548, 80.4402, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_alawwa', NULL, 'dist_kurunegala', 'Alawwa', NULL, NULL, 7.32866, 80.21732, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_alayadivembu', NULL, 'dist_ampara', 'Alayadivembu', NULL, NULL, 7.17133, 81.80837, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ambagamuwa', NULL, 'dist_nuwara_eliya', 'Ambagamuwa', NULL, NULL, 6.86416, 80.56991, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ambalangoda', NULL, 'dist_galle', 'Ambalangoda', NULL, NULL, 6.22248, 80.1019, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ambalantota', NULL, 'dist_hambantota', 'Ambalantota', NULL, NULL, 6.16099, 80.96284, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ambanganga', NULL, 'dist_matale', 'Ambanganga', NULL, NULL, 7.56157, 80.67855, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ambanpola', NULL, 'dist_kurunegala', 'Ambanpola', NULL, NULL, 7.90768, 80.2242, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ampara', NULL, 'dist_ampara', 'Ampara', NULL, NULL, 7.27682, 81.59672, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_anamaduwa', NULL, 'dist_puttalam', 'Anamaduwa', NULL, NULL, 7.90556, 79.99971, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_angunakolapelessa', NULL, 'dist_hambantota', 'Angunakolapelessa', NULL, NULL, 6.19295, 80.85098, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_arachchikattuwa', NULL, 'dist_puttalam', 'Arachchikattuwa', NULL, NULL, 7.67795, 79.84864, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_aranayake', NULL, 'dist_kegalle', 'Aranayake', NULL, NULL, 7.16729, 80.44301, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_athuraliya', NULL, 'dist_matara', 'Athuraliya', NULL, NULL, 6.11711, 80.50922, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_attanagalla', NULL, 'dist_gampaha', 'Attanagalla', NULL, NULL, 7.11443, 80.11016, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ayagama', NULL, 'dist_ratnapura', 'Ayagama', NULL, NULL, 6.65134, 80.29188, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_badalkumbura', NULL, 'dist_monaragala', 'Badalkumbura', NULL, NULL, 6.86978, 81.2163, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_baddegama', NULL, 'dist_galle', 'Baddegama', NULL, NULL, 6.13663, 80.22046, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_badulla', NULL, 'dist_badulla', 'Badulla', NULL, NULL, 6.98654, 81.08909, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_balangoda', NULL, 'dist_ratnapura', 'Balangoda', NULL, NULL, 6.62731, 80.77004, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_balapitiya', NULL, 'dist_galle', 'Balapitiya', NULL, NULL, 6.31454, 80.0507, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bamunakotuwa', NULL, 'dist_kurunegala', 'Bamunakotuwa', NULL, NULL, 7.54791, 80.253, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bandaragama', NULL, 'dist_kalutara', 'Bandaragama', NULL, NULL, 6.71847, 79.97575, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bandarawela', NULL, 'dist_badulla', 'Bandarawela', NULL, NULL, 6.82987, 81.00606, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_beliatta', NULL, 'dist_hambantota', 'Beliatta', NULL, NULL, 6.05136, 80.72058, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bentota', NULL, 'dist_galle', 'Bentota', NULL, NULL, 6.3866, 80.05595, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_beruwala', NULL, 'dist_kalutara', 'Beruwala', NULL, NULL, 6.4888, 80.00469, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bibile', NULL, 'dist_monaragala', 'Bibile', NULL, NULL, 7.18785, 81.29285, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bingiriya', NULL, 'dist_kurunegala', 'Bingiriya', NULL, NULL, 7.60741, 79.96875, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_biyagama', NULL, 'dist_gampaha', 'Biyagama', NULL, NULL, 6.96872, 79.97859, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bope_poddala', NULL, 'dist_galle', 'Bope-Poddala', NULL, NULL, 6.08393, 80.21655, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bulathkohipitiya', NULL, 'dist_kegalle', 'Bulathkohipitiya', NULL, NULL, 7.0988, 80.35599, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_bulathsinhala', NULL, 'dist_kalutara', 'Bulathsinhala', NULL, NULL, 6.64845, 80.17441, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_buttala', NULL, 'dist_monaragala', 'Buttala', NULL, NULL, 6.66262, 81.29539, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_chilaw', NULL, 'dist_puttalam', 'Chilaw', NULL, NULL, 7.5793, 79.83813, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_colombo', NULL, 'dist_colombo', 'Colombo', NULL, NULL, 6.94411, 79.85937, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_damana', NULL, 'dist_ampara', 'Damana', NULL, NULL, 7.13477, 81.63124, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dambulla', NULL, 'dist_matale', 'Dambulla', NULL, NULL, 7.87592, 80.71958, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dankotuwa', NULL, 'dist_puttalam', 'Dankotuwa', NULL, NULL, 7.32123, 79.90559, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dehiattakandiya', NULL, 'dist_ampara', 'Dehiattakandiya', NULL, NULL, 7.62069, 81.08255, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dehiowita', NULL, 'dist_kegalle', 'Dehiowita', NULL, NULL, 6.93907, 80.28103, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dehiwala', NULL, 'dist_colombo', 'Dehiwala', NULL, NULL, 6.85842, 79.87583, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_delft', NULL, 'dist_jaffna', 'Delft', NULL, NULL, 9.51101, 79.68848, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_deltota', NULL, 'dist_kandy', 'Deltota', NULL, NULL, 7.18257, 80.70087, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_deraniyagala', NULL, 'dist_kegalle', 'Deraniyagala', NULL, NULL, 6.90699, 80.40196, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_devinuwara', NULL, 'dist_matara', 'Devinuwara', NULL, NULL, 5.97692, 80.61459, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dikwella', NULL, 'dist_matara', 'Dikwella', NULL, NULL, 5.98538, 80.67365, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dimbulagala', NULL, 'dist_polonnaruwa', 'Dimbulagala', NULL, NULL, 7.78428, 81.1252, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_divulapitiya', NULL, 'dist_gampaha', 'Divulapitiya', NULL, NULL, 7.25399, 80.00675, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dodangoda', NULL, 'dist_kalutara', 'Dodangoda', NULL, NULL, 6.57148, 80.04444, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_doluwa', NULL, 'dist_kandy', 'Doluwa', NULL, NULL, 7.16878, 80.64623, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_dompe', NULL, 'dist_gampaha', 'Dompe', NULL, NULL, 6.99059, 80.09872, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_eheliyagoda', NULL, 'dist_ratnapura', 'Eheliyagoda', NULL, NULL, 6.83774, 80.22731, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ehetuwewa', NULL, 'dist_kurunegala', 'Ehetuwewa', NULL, NULL, 7.96481, 80.35736, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_elahera', NULL, 'dist_polonnaruwa', 'Elahera', NULL, NULL, 7.81493, 80.84355, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_elapatha', NULL, 'dist_ratnapura', 'Elapatha', NULL, NULL, 6.66309, 80.35407, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ella', NULL, 'dist_badulla', 'Ella', NULL, NULL, 6.86775, 81.06638, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_elpitiya', NULL, 'dist_galle', 'Elpitiya', NULL, NULL, 6.29007, 80.18632, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_embilipitiya', NULL, 'dist_ratnapura', 'Embilipitiya', NULL, NULL, 6.35517, 80.8133, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_eravur_pattu', NULL, 'dist_batticaloa', 'Eravur Pattu', NULL, NULL, 7.70664, 81.4723, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_eravur_town', NULL, 'dist_batticaloa', 'Eravur Town', NULL, NULL, 7.77559, 81.60821, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_galenbidunuwewa', NULL, 'dist_anuradhapura', 'Galenbidunuwewa', NULL, NULL, 8.26804, 80.70846, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_galewela', NULL, 'dist_matale', 'Galewela', NULL, NULL, 7.7789, 80.57053, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_galgamuwa', NULL, 'dist_kurunegala', 'Galgamuwa', NULL, NULL, 8.01882, 80.26134, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_galigamuwa', NULL, 'dist_kegalle', 'Galigamuwa', NULL, NULL, 7.2163, 80.30514, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_galle', NULL, 'dist_galle', 'Galle Four Gravets', NULL, NULL, 6.05352, 80.20757, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_galnewa', NULL, 'dist_anuradhapura', 'Galnewa', NULL, NULL, 8.01967, 80.44954, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_gampaha', NULL, 'dist_gampaha', 'Gampaha', NULL, NULL, 7.07103, 79.99432, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ganewatta', NULL, 'dist_kurunegala', 'Ganewatta', NULL, NULL, 7.65658, 80.37008, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ganga_ihala_korale', NULL, 'dist_kandy', 'Ganga Ihala Korale', NULL, NULL, 7.11294, 80.51417, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_gangawata_korale', NULL, 'dist_kandy', 'Gangawata Korale', NULL, NULL, 7.27266, 80.63859, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_giribawa', NULL, 'dist_kurunegala', 'Giribawa', NULL, NULL, 8.10391, 80.18309, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_godakawela', NULL, 'dist_ratnapura', 'Godakawela', NULL, NULL, 6.49798, 80.64234, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_gomarankadawala', NULL, 'dist_trincomalee', 'Gomarankadawala', NULL, NULL, 8.74585, 80.96586, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_gonapinuwala', NULL, 'dist_galle', 'Gonapinuwala', NULL, NULL, 6.16599, 80.13129, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_habaraduwa', NULL, 'dist_galle', 'Habaraduwa', NULL, NULL, 6.00132, 80.32172, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_hakmana', NULL, 'dist_matara', 'Hakmana', NULL, NULL, 6.09499, 80.6493, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_haldummulla', NULL, 'dist_badulla', 'Haldummulla', NULL, NULL, 6.70135, 80.96482, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_hali_ela', NULL, 'dist_badulla', 'Hali-Ela', NULL, NULL, 6.94544, 81.02004, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_hambantota', NULL, 'dist_hambantota', 'Hambantota', NULL, NULL, 6.20535, 81.1229, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_hanguranketa', NULL, 'dist_nuwara_eliya', 'Hanguranketa', NULL, NULL, 7.12289, 80.7767, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_haputale', NULL, 'dist_badulla', 'Haputale', NULL, NULL, 6.79199, 80.96205, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_harispattuwa', NULL, 'dist_kandy', 'Harispattuwa', NULL, NULL, 7.32837, 80.5882, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_hatharaliyadda', NULL, 'dist_kandy', 'Hatharaliyadda', NULL, NULL, 7.33193, 80.48049, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_higurakgoda', NULL, 'dist_polonnaruwa', 'Higurakgoda', NULL, NULL, 8.11258, 80.86913, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_hikkaduwa', NULL, 'dist_galle', 'Hikkaduwa', NULL, NULL, 6.13971, 80.12235, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_homagama', NULL, 'dist_colombo', 'Homagama', NULL, NULL, 6.83358, 80.01571, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_horana', NULL, 'dist_kalutara', 'Horana', NULL, NULL, 6.75632, 80.05555, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_horowpathana', NULL, 'dist_anuradhapura', 'Horowpathana', NULL, NULL, 8.51365, 80.85236, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ibbagamuwa', NULL, 'dist_kurunegala', 'Ibbagamuwa', NULL, NULL, 7.61805, 80.47105, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_imaduwa', NULL, 'dist_galle', 'Imaduwa', NULL, NULL, 6.0326, 80.35832, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_imbulpe', NULL, 'dist_ratnapura', 'Imbulpe', NULL, NULL, 6.71515, 80.73428, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ingiriya', NULL, 'dist_kalutara', 'Ingiriya', NULL, NULL, 6.76296, 80.15178, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ipalogama', NULL, 'dist_anuradhapura', 'Ipalogama', NULL, NULL, 8.08513, 80.50848, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_irakkamam', NULL, 'dist_ampara', 'Irakkamam', NULL, NULL, 7.24171, 81.72409, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_islands_north_kayts', NULL, 'dist_jaffna', 'Islands North(Kayts)', NULL, NULL, 9.67523, 79.85172, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_islands_south_velanai', NULL, 'dist_jaffna', 'Islands South(Velanai)', NULL, NULL, 9.62099, 79.89047, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ja_ela', NULL, 'dist_gampaha', 'Ja Ela', NULL, NULL, 7.07232, 79.90907, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_jaffna', NULL, 'dist_jaffna', 'Jaffna', NULL, NULL, 9.66336, 80.02144, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kaburupitiya', NULL, 'dist_matara', 'Kaburupitiya', NULL, NULL, 6.06592, 80.5605, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kaduwela', NULL, 'dist_colombo', 'Kaduwela', NULL, NULL, 6.90328, 79.97746, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kahatagasdigiliya', NULL, 'dist_anuradhapura', 'Kahatagasdigiliya', NULL, NULL, 8.42363, 80.71195, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kahawattha', NULL, 'dist_ratnapura', 'Kahawattha', NULL, NULL, 6.5279, 80.54538, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kalawana', NULL, 'dist_ratnapura', 'Kalawana', NULL, NULL, 6.46381, 80.45282, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kalmunai', NULL, 'dist_ampara', 'Kalmunai', NULL, NULL, 7.42013, 81.81588, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kalpitiya', NULL, 'dist_puttalam', 'Kalpitiya', NULL, NULL, 8.12401, 79.74175, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kalutara', NULL, 'dist_kalutara', 'Kalutara', NULL, NULL, 6.62005, 79.97116, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kandavalai', NULL, 'dist_kilinochchi', 'Kandavalai', NULL, NULL, 9.4465, 80.48611, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kandeketiya', NULL, 'dist_badulla', 'Kandeketiya', NULL, NULL, 7.12854, 80.9934, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kantale', NULL, 'dist_trincomalee', 'Kantale', NULL, NULL, 8.34647, 81.0577, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_karachchi', NULL, 'dist_kilinochchi', 'Karachchi', NULL, NULL, 9.35841, 80.33307, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_karainagar', NULL, 'dist_jaffna', 'Karainagar', NULL, NULL, 9.73535, 79.87539, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_karaitivu', NULL, 'dist_ampara', 'Karaitivu', NULL, NULL, 7.37293, 81.83415, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_karandeniya', NULL, 'dist_galle', 'Karandeniya', NULL, NULL, 6.3009, 80.10053, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_karuwalagaswewa', NULL, 'dist_puttalam', 'Karuwalagaswewa', NULL, NULL, 8.11883, 80.00009, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_katana', NULL, 'dist_gampaha', 'Katana', NULL, NULL, 7.19393, 79.88965, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_katharagama', NULL, 'dist_monaragala', 'Katharagama', NULL, NULL, 6.49586, 81.39288, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kattankudy', NULL, 'dist_batticaloa', 'Kattankudy', NULL, NULL, 7.68274, 81.73223, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_katuwana', NULL, 'dist_hambantota', 'Katuwana', NULL, NULL, 6.26349, 80.71592, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kebithigollewa', NULL, 'dist_anuradhapura', 'Kebithigollewa', NULL, NULL, 8.71599, 80.70838, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kegalle', NULL, 'dist_kegalle', 'Kegalle', NULL, NULL, 7.20847, 80.36835, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kekirawa', NULL, 'dist_anuradhapura', 'Kekirawa', NULL, NULL, 8.05955, 80.62391, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kelaniya', NULL, 'dist_gampaha', 'Kelaniya', NULL, NULL, 6.97061, 79.91008, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kesbewa', NULL, 'dist_colombo', 'Kesbewa', NULL, NULL, 6.80307, 79.92824, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kinniya', NULL, 'dist_trincomalee', 'Kinniya', NULL, NULL, 8.43497, 81.16369, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kiriella', NULL, 'dist_ratnapura', 'Kiriella', NULL, NULL, 6.75758, 80.27566, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kirinda_puhulwella', NULL, 'dist_matara', 'Kirinda Puhulwella', NULL, NULL, 6.04674, 80.63631, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kobeigane', NULL, 'dist_kurunegala', 'Kobeigane', NULL, NULL, 7.68413, 80.10019, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kolonna', NULL, 'dist_ratnapura', 'Kolonna', NULL, NULL, 6.39065, 80.6794, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kolonnawa', NULL, 'dist_colombo', 'Kolonnawa', NULL, NULL, 6.93452, 79.91533, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_koralai_pattu', NULL, 'dist_batticaloa', 'Koralai Pattu', NULL, NULL, 7.90619, 81.54634, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_koralai_pattu_central', NULL, 'dist_batticaloa', 'Koralai Pattu Central', NULL, NULL, 7.93044, 81.51578, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_koralai_pattu_north', NULL, 'dist_batticaloa', 'Koralai Pattu North', NULL, NULL, 8.08784, 81.3953, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_koralai_pattu_south', NULL, 'dist_batticaloa', 'Koralai Pattu South', NULL, NULL, 7.85931, 81.37169, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_koralai_pattu_west', NULL, 'dist_batticaloa', 'Koralai Pattu West', NULL, NULL, 7.91857, 81.49317, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kotapola', NULL, 'dist_matara', 'Kotapola', NULL, NULL, 6.32265, 80.53927, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kotawehera', NULL, 'dist_kurunegala', 'Kotawehera', NULL, NULL, 7.86594, 80.12452, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kothmale', NULL, 'dist_nuwara_eliya', 'Kothmale', NULL, NULL, 7.03856, 80.65595, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kuchchaweli', NULL, 'dist_trincomalee', 'Kuchchaweli', NULL, NULL, 8.81454, 81.04746, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kuliyapitiya_east', NULL, 'dist_kurunegala', 'Kuliyapitiya East', NULL, NULL, 7.46881, 80.16916, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kuliyapitiya_west', NULL, 'dist_kurunegala', 'Kuliyapitiya West', NULL, NULL, 7.47282, 80.05501, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kundasale', NULL, 'dist_kandy', 'Kundasale', NULL, NULL, 7.30506, 80.70904, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kurunegala', NULL, 'dist_kurunegala', 'Kurunegala', NULL, NULL, 7.51083, 80.35348, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_kuruvita', NULL, 'dist_ratnapura', 'Kuruvita', NULL, NULL, 6.7997, 80.3551, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_laggala', NULL, 'dist_matale', 'Laggala', NULL, NULL, 7.55567, 80.80795, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_lahugala', NULL, 'dist_ampara', 'Lahugala', NULL, NULL, 6.74722, 81.69978, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_lankapura', NULL, 'dist_polonnaruwa', 'Lankapura', NULL, NULL, 8.05787, 81.09536, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_lunugala', NULL, 'dist_badulla', 'Lunugala', NULL, NULL, 7.03823, 81.18769, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_lunugamwehera', NULL, 'dist_hambantota', 'Lunugamwehera', NULL, NULL, 6.33211, 81.16294, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_madampe', NULL, 'dist_puttalam', 'Madampe', NULL, NULL, 7.51802, 79.86436, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_madhu', NULL, 'dist_mannar', 'Madhu', NULL, NULL, 8.84645, 80.22581, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_madulla', NULL, 'dist_monaragala', 'Madulla', NULL, NULL, 7.15963, 81.43018, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_madurawala', NULL, 'dist_kalutara', 'Madurawala', NULL, NULL, 6.65181, 80.09371, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mahakumbukkadawala', NULL, 'dist_puttalam', 'Mahakumbukkadawala', NULL, NULL, 7.84897, 79.90505, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mahaoya', NULL, 'dist_ampara', 'Mahaoya', NULL, NULL, 7.56138, 81.34863, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mahara', NULL, 'dist_gampaha', 'Mahara', NULL, NULL, 7.02918, 80.01398, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_maharagama', NULL, 'dist_colombo', 'Maharagama', NULL, NULL, 6.85686, 79.94188, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mahawewa', NULL, 'dist_puttalam', 'Mahawewa', NULL, NULL, 7.45511, 79.84995, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mahawilachchiya', NULL, 'dist_anuradhapura', 'Mahawilachchiya', NULL, NULL, 8.53905, 80.18027, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mahiyanganaya', NULL, 'dist_badulla', 'Mahiyanganaya', NULL, NULL, 7.43716, 81.08325, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_maho', NULL, 'dist_kurunegala', 'Maho', NULL, NULL, 7.80548, 80.29054, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_malimbada', NULL, 'dist_matara', 'Malimbada', NULL, NULL, 6.01966, 80.49898, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mallawapitiya', NULL, 'dist_kurunegala', 'Mallawapitiya', NULL, NULL, 7.46819, 80.39053, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_manmunai_north', NULL, 'dist_batticaloa', 'Manmunai North', NULL, NULL, 7.72704, 81.68532, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_manmunai_pattu', NULL, 'dist_batticaloa', 'Manmunai Pattu', NULL, NULL, 7.63953, 81.75262, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_manmunai_south_and_eruvil_pattu', NULL, 'dist_batticaloa', 'Manmunai South & Eruvil Pattu', NULL, NULL, 7.51912, 81.79222, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_manmunai_south_west', NULL, 'dist_batticaloa', 'Manmunai South West', NULL, NULL, 7.56635, 81.66022, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_manmunai_west', NULL, 'dist_batticaloa', 'Manmunai West', NULL, NULL, 7.63273, 81.59823, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mannar_town', NULL, 'dist_mannar', 'Mannar Town', NULL, NULL, 8.99223, 79.88593, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_manthai_east', NULL, 'dist_mullaitivu', 'Manthai East', NULL, NULL, 9.05334, 80.30955, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_manthai_west', NULL, 'dist_mannar', 'Manthai West', NULL, NULL, 9.02716, 80.11173, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_maritimepattu', NULL, 'dist_mullaitivu', 'Maritimepattu', NULL, NULL, 9.1649, 80.79295, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_maspotha', NULL, 'dist_kurunegala', 'Maspotha', NULL, NULL, 7.55814, 80.3245, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_matale', NULL, 'dist_matale', 'Matale', NULL, NULL, 7.54082, 80.63009, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_matara_four_gravets', NULL, 'dist_matara', 'Matara Four Gravets', NULL, NULL, 5.96311, 80.56338, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_matugama', NULL, 'dist_kalutara', 'Matugama', NULL, NULL, 6.48832, 80.09105, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mawanella', NULL, 'dist_kegalle', 'Mawanella', NULL, NULL, 7.23012, 80.47199, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mawathagama', NULL, 'dist_kurunegala', 'Mawathagama', NULL, NULL, 7.4246, 80.44512, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_medadumbara', NULL, 'dist_kandy', 'Medadumbara', NULL, NULL, 7.30278, 80.80023, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_medagama', NULL, 'dist_monaragala', 'Medagama', NULL, NULL, 7.05259, 81.29239, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_medawachchiya', NULL, 'dist_anuradhapura', 'Medawachchiya', NULL, NULL, 8.58854, 80.49635, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_medirigiriya', NULL, 'dist_polonnaruwa', 'Medirigiriya', NULL, NULL, 8.18411, 81.0399, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_meegahakiula', NULL, 'dist_badulla', 'Meegahakiula', NULL, NULL, 7.1257, 81.08246, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mihinthale', NULL, 'dist_anuradhapura', 'Mihinthale', NULL, NULL, 8.34893, 80.54496, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_millaniya', NULL, 'dist_kalutara', 'Millaniya', NULL, NULL, 6.65849, 80.03168, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_minipe', NULL, 'dist_kandy', 'Minipe', NULL, NULL, 7.34781, 80.94979, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_minuwangoda', NULL, 'dist_gampaha', 'Minuwangoda', NULL, NULL, 7.15508, 79.97876, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mirigama', NULL, 'dist_gampaha', 'Mirigama', NULL, NULL, 7.22505, 80.1229, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_monaragala', NULL, 'dist_monaragala', 'Monaragala', NULL, NULL, 6.83182, 81.35455, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_moratuwa', NULL, 'dist_colombo', 'Moratuwa', NULL, NULL, 6.78307, 79.89163, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_morawewa', NULL, 'dist_trincomalee', 'Morawewa', NULL, NULL, 8.62629, 81.01893, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mulatiyana', NULL, 'dist_matara', 'Mulatiyana', NULL, NULL, 6.1472, 80.58662, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_mundel', NULL, 'dist_puttalam', 'Mundel', NULL, NULL, 7.85789, 79.81489, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_musali', NULL, 'dist_mannar', 'Musali', NULL, NULL, 8.67665, 80.02078, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_muthur', NULL, 'dist_trincomalee', 'Muthur', NULL, NULL, 8.43584, 81.29597, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nachchaduwa', NULL, 'dist_anuradhapura', 'Nachchaduwa', NULL, NULL, 8.25347, 80.42169, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nagoda', NULL, 'dist_galle', 'Nagoda', NULL, NULL, 6.19958, 80.31293, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nallur', NULL, 'dist_jaffna', 'Nallur', NULL, NULL, 9.66901, 80.04868, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nanaddan', NULL, 'dist_mannar', 'Nanaddan', NULL, NULL, 8.83503, 79.99457, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_narammala', NULL, 'dist_kurunegala', 'Narammala', NULL, NULL, 7.39731, 80.19336, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nattandiya', NULL, 'dist_puttalam', 'Nattandiya', NULL, NULL, 7.39672, 79.87422, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_naula', NULL, 'dist_matale', 'Naula', NULL, NULL, 7.68881, 80.7078, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_navithanveli', NULL, 'dist_ampara', 'Navithanveli', NULL, NULL, 7.41956, 81.76304, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nawagattegama', NULL, 'dist_puttalam', 'Nawagattegama', NULL, NULL, 8.0127, 80.08885, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_negombo', NULL, 'dist_gampaha', 'Negombo', NULL, NULL, 7.21333, 79.84471, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_neluwa', NULL, 'dist_galle', 'Neluwa', NULL, NULL, 6.36007, 80.41101, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nikaweratiya', NULL, 'dist_kurunegala', 'Nikaweratiya', NULL, NULL, 7.76306, 80.14601, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nintavur', NULL, 'dist_ampara', 'Nintavur', NULL, NULL, 7.32621, 81.84, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nivithigala', NULL, 'dist_ratnapura', 'Nivithigala', NULL, NULL, 6.56941, 80.45691, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_niyagama', NULL, 'dist_galle', 'Niyagama', NULL, NULL, 6.30208, 80.25227, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nochchiyagama', NULL, 'dist_anuradhapura', 'Nochchiyagama', NULL, NULL, 8.3326, 80.1244, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nuwara_eliya', NULL, 'dist_nuwara_eliya', 'Nuwara Eliya', NULL, NULL, 6.90726, 80.73221, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nuwaragam_palatha_central', NULL, 'dist_anuradhapura', 'Nuwaragam Palatha Central', NULL, NULL, 8.4153, 80.35167, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_nuwaragam_palatha_east', NULL, 'dist_anuradhapura', 'Nuwaragam Palatha East', NULL, NULL, 8.309, 80.44571, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_oddusuddan', NULL, 'dist_mullaitivu', 'Oddusuddan', NULL, NULL, 9.20054, 80.53465, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_okewela', NULL, 'dist_hambantota', 'Okewela', NULL, NULL, 6.12999, 80.69297, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_opanayake', NULL, 'dist_ratnapura', 'Opanayake', NULL, NULL, 6.61024, 80.62581, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pachchilaipalli', NULL, 'dist_kilinochchi', 'Pachchilaipalli', NULL, NULL, 9.58877, 80.35985, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_padavi_sri_pura', NULL, 'dist_trincomalee', 'Padavi Sri Pura', NULL, NULL, 8.91522, 80.85624, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_padaviya', NULL, 'dist_anuradhapura', 'Padaviya', NULL, NULL, 8.85079, 80.7863, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_padiyathalawa', NULL, 'dist_ampara', 'Padiyathalawa', NULL, NULL, 7.42746, 81.26102, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_padukka', NULL, 'dist_colombo', 'Padukka', NULL, NULL, 6.83394, 80.12156, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_palagala', NULL, 'dist_anuradhapura', 'Palagala', NULL, NULL, 7.90572, 80.53735, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_palindanuwara', NULL, 'dist_kalutara', 'Palindanuwara', NULL, NULL, 6.50609, 80.27386, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pallama', NULL, 'dist_puttalam', 'Pallama', NULL, NULL, 7.73041, 79.93404, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pallepola', NULL, 'dist_matale', 'Pallepola', NULL, NULL, 7.64719, 80.59972, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_palugaswewa', NULL, 'dist_anuradhapura', 'Palugaswewa', NULL, NULL, 8.08204, 80.71978, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_panadura', NULL, 'dist_kalutara', 'Panadura', NULL, NULL, 6.71528, 79.92314, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_panduwasnuwara_east', NULL, 'dist_kurunegala', 'Panduwasnuwara East', NULL, NULL, 7.55691, 80.1436, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_panduwasnuwara_west', NULL, 'dist_kurunegala', 'Panduwasnuwara West', NULL, NULL, 7.59977, 80.07799, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pannala', NULL, 'dist_kurunegala', 'Pannala', NULL, NULL, 7.36215, 80.03058, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_panvila', NULL, 'dist_kandy', 'Panvila', NULL, NULL, 7.40981, 80.74129, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pasbagekorale', NULL, 'dist_kandy', 'Pasbagekorale', NULL, NULL, 7.01873, 80.53626, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pasgoda', NULL, 'dist_matara', 'Pasgoda', NULL, NULL, 6.2764, 80.60861, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_passara', NULL, 'dist_badulla', 'Passara', NULL, NULL, 6.96457, 81.14761, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pathadumbara', NULL, 'dist_kandy', 'Pathadumbara', NULL, NULL, 7.35044, 80.66138, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pathahewaheta', NULL, 'dist_kandy', 'Pathahewaheta', NULL, NULL, 7.22969, 80.70598, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pelmadulla', NULL, 'dist_ratnapura', 'Pelmadulla', NULL, NULL, 6.63576, 80.50909, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pitabaddara', NULL, 'dist_matara', 'Pitabaddara', NULL, NULL, 6.23912, 80.47316, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_polgahawela', NULL, 'dist_kurunegala', 'Polgahawela', NULL, NULL, 7.37494, 80.3098, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_polpitigama', NULL, 'dist_kurunegala', 'Polpitigama', NULL, NULL, 7.80332, 80.42816, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_poojapitiya', NULL, 'dist_kandy', 'Poojapitiya', NULL, NULL, 7.40024, 80.56575, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_poonakary', NULL, 'dist_kilinochchi', 'Poonakary', NULL, NULL, 9.39671, 80.17143, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_porativu_pattu', NULL, 'dist_batticaloa', 'Porativu Pattu', NULL, NULL, 7.49753, 81.7046, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_pottuvil', NULL, 'dist_ampara', 'Pottuvil', NULL, NULL, 6.96413, 81.78272, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_puthukkudiyiruppu', NULL, 'dist_mullaitivu', 'Puthukkudiyiruppu', NULL, NULL, 9.3137, 80.63795, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_puttalam', NULL, 'dist_puttalam', 'Puttalam', NULL, NULL, 8.02635, 79.86372, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_rajanganaya', NULL, 'dist_anuradhapura', 'Rajanganaya', NULL, NULL, 8.18529, 80.17969, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_rambewa', NULL, 'dist_anuradhapura', 'Rambewa', NULL, NULL, 8.47535, 80.55066, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_rambukkana', NULL, 'dist_kegalle', 'Rambukkana', NULL, NULL, 7.32463, 80.38608, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_rasnayakapura', NULL, 'dist_kurunegala', 'Rasnayakapura', NULL, NULL, 7.76566, 80.02518, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ratmalana', NULL, 'dist_colombo', 'Ratmalana', NULL, NULL, 6.82701, 79.8777, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ratnapura', NULL, 'dist_ratnapura', 'Ratnapura', NULL, NULL, 6.73182, 80.48263, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_rattota', NULL, 'dist_matale', 'Rattota', NULL, NULL, 7.48619, 80.68515, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_rideegama', NULL, 'dist_kurunegala', 'Rideegama', NULL, NULL, 7.51692, 80.51843, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_rideemaliyadda', NULL, 'dist_badulla', 'Rideemaliyadda', NULL, NULL, 7.27406, 81.12856, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ruwanwella', NULL, 'dist_kegalle', 'Ruwanwella', NULL, NULL, 7.06405, 80.21871, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_sainthamaruthu', NULL, 'dist_ampara', 'Sainthamaruthu', NULL, NULL, 7.39202, 81.83289, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_sammanthurai', NULL, 'dist_ampara', 'Sammanthurai', NULL, NULL, 7.32699, 81.76662, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_seethawaka', NULL, 'dist_colombo', 'Seethawaka', NULL, NULL, 6.9227, 80.14712, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_seruvila', NULL, 'dist_trincomalee', 'Seruvila', NULL, NULL, 8.30022, 81.25014, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_sevanagala', NULL, 'dist_monaragala', 'Sevanagala', NULL, NULL, 6.37636, 80.93014, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_siyambalanduwa', NULL, 'dist_monaragala', 'Siyambalanduwa', NULL, NULL, 6.8494, 81.52693, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_sooriyawewa', NULL, 'dist_hambantota', 'Sooriyawewa', NULL, NULL, 6.29295, 81.01462, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_soranathota', NULL, 'dist_badulla', 'Soranathota', NULL, NULL, 7.04519, 81.04976, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_sri_jayawardanapura_kotte', NULL, 'dist_colombo', 'Sri Jayawardanapura Kotte', NULL, NULL, 6.89095, 79.89836, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_tangalle', NULL, 'dist_hambantota', 'Tangalle', NULL, NULL, 6.07215, 80.82637, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thalawa', NULL, 'dist_anuradhapura', 'Thalawa', NULL, NULL, 8.1836, 80.38065, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thamankaduwa', NULL, 'dist_polonnaruwa', 'Thamankaduwa', NULL, NULL, 7.87756, 80.98717, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thambalagamuwa', NULL, 'dist_trincomalee', 'Thambalagamuwa', NULL, NULL, 8.50711, 81.0489, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thambuththegama', NULL, 'dist_anuradhapura', 'Thambuththegama', NULL, NULL, 8.15563, 80.31666, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thanamalwila', NULL, 'dist_monaragala', 'Thanamalwila', NULL, NULL, 6.49609, 80.99953, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thawalama', NULL, 'dist_galle', 'Thawalama', NULL, NULL, 6.29353, 80.35544, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thenmaradchi_chavakachcheri', NULL, 'dist_jaffna', 'Thenmaradchi(Chavakachcheri)', NULL, NULL, 9.67727, 80.19047, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thihagoda', NULL, 'dist_matara', 'Thihagoda', NULL, NULL, 6.01002, 80.56077, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_colombo_thimbirigasyaya', NULL, 'dist_colombo', 'Thimbirigasyaya', NULL, NULL, 6.89962, 79.86985, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thirappane', NULL, 'dist_anuradhapura', 'Thirappane', NULL, NULL, 8.20655, 80.55708, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thissamaharama', NULL, 'dist_hambantota', 'Thissamaharama', NULL, NULL, 6.3799, 81.45178, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_thunukkai', NULL, 'dist_mullaitivu', 'Thunukkai', NULL, NULL, 9.22187, 80.2877, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_tirukkovil', NULL, 'dist_ampara', 'Tirukkovil', NULL, NULL, 7.09593, 81.80249, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_town_and_gravets', NULL, 'dist_trincomalee', 'Town & Gravets', NULL, NULL, 8.58229, 81.17518, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_tumpane', NULL, 'dist_kandy', 'Tumpane', NULL, NULL, 7.36568, 80.51466, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_udapalatha', NULL, 'dist_kandy', 'Udapalatha', NULL, NULL, 7.12518, 80.60543, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_udubaddawa', NULL, 'dist_kurunegala', 'Udubaddawa', NULL, NULL, 7.48024, 79.94756, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ududumbara', NULL, 'dist_kandy', 'Ududumbara', NULL, NULL, 7.32882, 80.87559, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_udunuwara', NULL, 'dist_kandy', 'Udunuwara', NULL, NULL, 7.22274, 80.55941, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_uhana', NULL, 'dist_ampara', 'Uhana', NULL, NULL, 7.40029, 81.5929, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_ukuwela', NULL, 'dist_matale', 'Ukuwela', NULL, NULL, 7.42958, 80.63834, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_uvaparanagama', NULL, 'dist_badulla', 'Uvaparanagama', NULL, NULL, 6.96609, 80.91739, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vadamaradchchi_east', NULL, 'dist_jaffna', 'Vadamaradchchi East', NULL, NULL, 9.6112, 80.41122, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vadamaradchchi_south_west_karaveddy', NULL, 'dist_jaffna', 'Vadamaradchchi South-West(Karaveddy)', NULL, NULL, 9.7762, 80.18399, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vadamaradchi_north_point_pedro', NULL, 'dist_jaffna', 'Vadamaradchi North(Point Pedro)', NULL, NULL, 9.80778, 80.21975, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_valikamam_east_kopay', NULL, 'dist_jaffna', 'Valikamam East(Kopay)', NULL, NULL, 9.73706, 80.09673, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_valikamam_north_thllippalai', NULL, 'dist_jaffna', 'Valikamam North(Thllippalai)', NULL, NULL, 9.78915, 80.04136, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_valikamam_south_west_sandilipay', NULL, 'dist_jaffna', 'Valikamam South West(Sandilipay)', NULL, NULL, 9.75116, 79.98062, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_valikamam_south_uduvil', NULL, 'dist_jaffna', 'Valikamam South(Uduvil)', NULL, NULL, 9.74508, 80.03499, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_valikamam_west_chankanai', NULL, 'dist_jaffna', 'Valikamam West(Chankanai)', NULL, NULL, 9.74136, 79.94568, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vanathavilluwa', NULL, 'dist_puttalam', 'Vanathavilluwa', NULL, NULL, 8.34299, 79.91052, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vavuniya', NULL, 'dist_vavuniya', 'Vavuniya', NULL, NULL, 8.83455, 80.45631, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vavuniya_north', NULL, 'dist_vavuniya', 'Vavuniya North', NULL, NULL, 9.00422, 80.57589, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vavuniya_south', NULL, 'dist_vavuniya', 'Vavuniya South', NULL, NULL, 8.73609, 80.51296, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_vengalacheddikulam', NULL, 'dist_vavuniya', 'Vengalacheddikulam', NULL, NULL, 8.69184, 80.29718, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_verugal', NULL, 'dist_trincomalee', 'Verugal', NULL, NULL, 8.31595, 81.35942, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_walallawita', NULL, 'dist_kalutara', 'Walallawita', NULL, NULL, 6.40697, 80.18698, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_walapane', NULL, 'dist_nuwara_eliya', 'Walapane', NULL, NULL, 7.09268, 80.88576, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_walasmulla', NULL, 'dist_hambantota', 'Walasmulla', NULL, NULL, 6.19915, 80.68201, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_warakapola', NULL, 'dist_kegalle', 'Warakapola', NULL, NULL, 7.20388, 80.23208, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_wariyapola', NULL, 'dist_kurunegala', 'Wariyapola', NULL, NULL, 7.66231, 80.23909, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_water_area', NULL, 'dist_batticaloa', 'Water Area', NULL, NULL, 7.75311, 81.63443, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_water_area_lagoon', NULL, 'dist_gampaha', 'Water Area(Lagoon)', NULL, NULL, 7.15506, 79.8492, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_wattala', NULL, 'dist_gampaha', 'Wattala', NULL, NULL, 7.03531, 79.88094, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_weerabugedara', NULL, 'dist_kurunegala', 'Weerabugedara', NULL, NULL, 7.4658, 80.27143, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_weeraketiya', NULL, 'dist_hambantota', 'Weeraketiya', NULL, NULL, 6.17238, 80.77193, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_weligama', NULL, 'dist_matara', 'Weligama', NULL, NULL, 5.96723, 80.44427, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_weligepola', NULL, 'dist_ratnapura', 'Weligepola', NULL, NULL, 6.54156, 80.74428, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_welikanda', NULL, 'dist_polonnaruwa', 'Welikanda', NULL, NULL, 8.0417, 81.23488, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_welimada', NULL, 'dist_badulla', 'Welimada', NULL, NULL, 6.86047, 80.88062, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_welioya', NULL, 'dist_mullaitivu', 'Welioya', NULL, NULL, 8.98164, 80.79354, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_welipitiya', NULL, 'dist_matara', 'Welipitiya', NULL, NULL, 6.01713, 80.43935, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_welivitiya_divitura', NULL, 'dist_galle', 'Welivitiya-Divitura', NULL, NULL, 6.20622, 80.18072, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_wellawaya', NULL, 'dist_monaragala', 'Wellawaya', NULL, NULL, 6.61187, 81.12213, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_wennappuwa', NULL, 'dist_puttalam', 'Wennappuwa', NULL, NULL, 7.32329, 79.85444, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_wilgamuwa', NULL, 'dist_matale', 'Wilgamuwa', NULL, NULL, 7.60287, 80.929, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_yakkalamulla', NULL, 'dist_galle', 'Yakkalamulla', NULL, NULL, 6.10733, 80.36061, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_yatawatta', NULL, 'dist_matale', 'Yatawatta', NULL, NULL, 7.54872, 80.58882, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_yatinuwara', NULL, 'dist_kandy', 'Yatinuwara', NULL, NULL, 7.28295, 80.53801, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('ds_yatiyantota', NULL, 'dist_kegalle', 'Yatiyantota', NULL, NULL, 7.02914, 80.37059, 'nsdi-survey-10k-2026-06-01', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Users
INSERT INTO users (id, email, display_name, preferred_language, marketplace_email_visible, created_at, updated_at) VALUES
('user_seller', 'seller@example.com', 'Test Seller', 'en', 1, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('user_buyer', 'buyer@example.com', 'Test Buyer', 'en', 1, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('user_transporter', 'transporter@example.com', 'Test Transporter', 'en', 1, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z')
ON CONFLICT(id) DO UPDATE SET
email = excluded.email,
display_name = excluded.display_name,
preferred_language = excluded.preferred_language,
marketplace_email_visible = excluded.marketplace_email_visible,
updated_at = excluded.updated_at;

-- Contact methods
INSERT INTO user_contact_methods (id, user_id, kind, label, value, marketplace_visible, created_at, updated_at) VALUES
('contact_seller_phone', 'user_seller', 'phone', 'Phone', '+94771234567', 1, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('contact_buyer_phone', 'user_buyer', 'phone', 'Phone', '+94777654321', 1, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('contact_transporter_phone', 'user_transporter', 'phone', 'Phone', '+94779998888', 1, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z')
ON CONFLICT(user_id, kind) WHERE kind IN ('phone', 'whatsapp') DO UPDATE SET
label = excluded.label,
value = excluded.value,
marketplace_visible = excluded.marketplace_visible,
updated_at = excluded.updated_at;

-- Sell offer: King Coconut (Thambili) at Rs. 10 (1000 cents), 100 pieces
-- Active dates use Sri Lanka civil time so local dev stays useful over time.
INSERT OR IGNORE INTO sell_offers (id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at) VALUES
('offer_coconut_1', 'user_seller', 'prod_coconut_thambili', 'Fresh King Coconuts', 100, 'piece', 1000, date('now', '+5 hours', '+30 minutes'), date('now', '+5 hours', '+30 minutes', '+9 days'), 'ds_galle', 'Can deliver nearby', 'published', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

INSERT OR IGNORE INTO sell_offer_delivery_ds (offer_id, ds_division_id, created_at) VALUES
('offer_coconut_1', 'ds_colombo', '2026-05-01T00:00:00Z');

-- Sell offer: King Coconut (Thambili) at Rs. 9 (900 cents), 50 pieces, origin Galle only (no delivery)
INSERT OR IGNORE INTO sell_offers (id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at) VALUES
('offer_coconut_2', 'user_seller', 'prod_coconut_thambili', 'King Coconuts from Galle only', 50, 'piece', 900, date('now', '+5 hours', '+30 minutes'), date('now', '+5 hours', '+30 minutes', '+9 days'), 'ds_galle', 'Pickup from Galle only', 'published', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Sell offer: Samba rice at Rs. 50 (5000 cents), 100 kg
INSERT OR IGNORE INTO sell_offers (id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at) VALUES
('offer_rice_1', 'user_seller', 'prod_rice_samba', 'Samba rice for sale', 100, 'kg', 5000, date('now', '+5 hours', '+30 minutes'), date('now', '+5 hours', '+30 minutes', '+9 days'), 'ds_jaffna', 'Pickup from Jaffna', 'published', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

-- Buy requests: King Coconut (Thambili)
INSERT OR IGNORE INTO buy_requests (id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, status, created_at, updated_at, published_at) VALUES
('request_coconut_1', 'user_buyer', 'prod_coconut_thambili', 'Need King Coconuts', 20, 'piece', 800, date('now', '+5 hours', '+30 minutes', '+1 day'), date('now', '+5 hours', '+30 minutes', '+4 days'), 'Can collect from Colombo', 'published', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z'),
('request_coconut_2', 'user_buyer', 'prod_coconut_thambili', 'Need more King Coconuts', 20, 'piece', 1100, date('now', '+5 hours', '+30 minutes'), date('now', '+5 hours', '+30 minutes', '+9 days'), 'Can collect', 'published', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

INSERT OR IGNORE INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES
('request_coconut_1', 'ds_colombo', '2026-05-01T00:00:00Z'),
('request_coconut_2', 'ds_colombo_thimbirigasyaya', '2026-05-01T00:00:00Z');

-- Buy request: Samba rice at Rs. 40 (4000 cents), 10 kg
INSERT OR IGNORE INTO buy_requests (id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, status, created_at, updated_at, published_at) VALUES
('request_rice_1', 'user_buyer', 'prod_rice_samba', 'Need Samba rice', 10, 'kg', 4000, date('now', '+5 hours', '+30 minutes'), date('now', '+5 hours', '+30 minutes', '+9 days'), 'Can collect from Jaffna', 'published', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

INSERT OR IGNORE INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES
('request_rice_1', 'ds_jaffna', '2026-05-01T00:00:00Z');

-- Transport service
INSERT OR IGNORE INTO transport_services (id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at) VALUES
('transport_galle_colombo', 'user_transporter', 'Galle to Colombo route', 'date_range', date('now', '+5 hours', '+30 minutes', '-1 month'), date('now', '+5 hours', '+30 minutes', '+11 months'), NULL, 'one_way', 'Small lorry available', 'published', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');

INSERT OR IGNORE INTO transport_service_pickup_ds (service_id, ds_division_id, created_at) VALUES
('transport_galle_colombo', 'ds_galle', '2026-05-01T00:00:00Z');

INSERT OR IGNORE INTO transport_service_dropoff_ds (service_id, ds_division_id, created_at) VALUES
('transport_galle_colombo', 'ds_colombo', '2026-05-01T00:00:00Z');
