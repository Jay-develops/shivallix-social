// Niches for the morning finder's targets. Same keys and labels as the panel (tools/assets/autofinder.js).
// `ov`: Overture "basic_category" values. `fsq`: a test on Foursquare's category label ("Dining and Drinking > Café").
export const NICHES = {
  restaurants: { label: 'Restaurants & cafés', ov: ['restaurant', 'casual_eatery', 'cafe', 'coffee_shop', 'fast_food_restaurant', 'food_and_beverage_store', 'bakery', 'dessert_shop'],
    fsq: /Restaurant|Caf[eé]|Coffee|Bakery|Dessert|Sweet|Food Truck|Juice|Tea Room|Diner|Pizz|Burger|Snack/i },
  beauty: { label: 'Salons, spas & beauty', ov: ['personal_or_beauty_service', 'personal_care_and_beauty_store', 'wellness_service'],
    fsq: /Salon|Spa|Beauty|Barber|Nail|Massage|Tattoo|Cosmetic|Wellness/i },
  clinics: { label: 'Doctors, dentists & clinics', ov: ['dental_clinic', 'physical_medicine_and_rehabilitation', 'specialized_health_care', 'vision_or_eye_care_clinic',
    'diagnostics_imaging_or_lab_service', 'complementary_and_alternative_medicine', 'health_care'],
    fsq: /Dentist|Doctor|Clinic|Physio|Physical Therap|Chiropract|Optometr|Medical Center|Dermatolog|Ayurved|Homeopath|Veterinar|Diagnostic/i },
  fitness: { label: 'Gyms, yoga & dance', ov: ['gym', 'fitness_studio', 'sport_or_fitness_facility'],
    fsq: /Gym|Fitness|Yoga|Pilates|Martial Arts|Dance Studio|Boxing|CrossFit/i },
  shops: { label: 'Shops & boutiques', ov: ['fashion_and_apparel_store', 'electronics_store', 'hardware_home_and_garden_store', 'arts_crafts_and_hobby_store',
    'flowers_and_gifts_store', 'specialty_store', 'sporting_goods_store', 'books_music_and_video_store'],
    fsq: /Boutique|Clothing|Jewel|Shoe|Furniture|Electronics|Hardware|Gift|Florist|Optical|Bookstore|Toy|Textile|Saree|Store$|Shop$/i },
  homes: { label: 'Real estate, interiors & builders', ov: ['real_estate_service', 'building_or_construction_service', 'home_service', 'design_service'],
    fsq: /Real Estate|Contractor|Interior|Architect|Construction|Home Service|Plumb|Electrician|Roof|Landscap|Pest|Cleaning|Painter|HVAC/i },
  education: { label: 'Coaching, tutors & preschools', ov: ['tutoring_service', 'specialty_school', 'preschool', 'educational_service'],
    fsq: /Tutor|Preschool|Coaching|Test Prep|Driving School|Language School|Music School|Art School|Daycare|Child Care/i },
  services: { label: 'Lawyers, accountants & services', ov: ['professional_service', 'attorney_or_law_firm', 'printing_service', 'event_or_party_service',
    'travel_service', 'automotive_service', 'b2b_service', 'financial_service'],
    fsq: /Lawyer|Attorney|Accountant|Tax|Insurance|Print|Event|Wedding|Photograph|Travel Agen|Auto|Car Wash|Mechanic|Consult|Marketing/i },
  hotels: { label: 'Hotels & guest houses', ov: ['hotel', 'lodging'], fsq: /Hotel|Lodg|Guest House|Bed and Breakfast|Motel|Hostel|Resort/i },
};
NICHES.all = { label: 'All useful types', ov: [...new Set(Object.values(NICHES).flatMap(n => n.ov))], fsq: /./ };

// Lead kinds a target can ask for.
// dm: no website and no WhatsApp mobile or email, only an Instagram account (DMs from @shivallix by the Social DM Sender).
export const KINDS = { nosite: 'No website', social: 'Facebook/Instagram page only', broken: 'Website broken', both: 'No website + broken', dm: 'Instagram DM only' };

// "Indian-run" (for targets outside India): Indian cuisine or a name that is clearly Indian.
export const INDIAN_NAME = /\b(patel|shah|desai|mehta|joshi|sharma|singh|gupta|reddy|rao|iyer|nair|pillai|desi|masala|tandoor|tandoori|biryani|dosa|chaat|bombay|mumbai|delhi|punjab|punjabi|gujarat|gujarati|kerala|madras|chennai|hyderabad|hyderabadi|bengal|bengali|india|indian|bharat|shree|shri|krishna|ganesh|laxmi|lakshmi|ganga|namaste|swagat|haveli|maharaja|maharani|saffron|chai|paneer|kulfi|sari|saree|ayurveda|ayurvedic)\b/i;
