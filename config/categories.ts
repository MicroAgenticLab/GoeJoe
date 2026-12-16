import type { Place } from "@/lib/model";
const office = "corporate_or_business_office",
  mall = "shopping_mall";
export const categories: Record<string, { label: string; partners: string[] }> =
  {
    coffee_shop: {
      label: "Coffee shop",
      partners: [office, "hotel", "college_university", "bookstore", "gym"],
    },
    restaurant: {
      label: "Restaurant",
      partners: ["hotel", office, "arts_and_entertainment", mall],
    },
    grocery_store: {
      label: "Grocery store",
      partners: ["pharmacy", "bakery", mall],
    },
    bakery: {
      label: "Bakery",
      partners: ["coffee_shop", "restaurant", office, "grocery_store"],
    },
    barber: { label: "Barbershop", partners: [mall, office, "gym"] },
    beauty_salon: {
      label: "Beauty salon",
      partners: [mall, "clothing_store", "gym"],
    },
    gym: {
      label: "Gym",
      partners: ["sporting_goods_store", office, "health_care"],
    },
    pharmacy: {
      label: "Pharmacy",
      partners: ["hospital", "dental_clinic", "doctors_office"],
    },
    dental_clinic: {
      label: "Dental office",
      partners: ["pharmacy", office, "doctors_office"],
    },
    automotive_repair: {
      label: "Auto repair shop",
      partners: ["gas_station", "auto_parts_store", "auto_dealer"],
    },
    pet_store: {
      label: "Pet store",
      partners: ["veterinarian", "pet_groomer"],
    },
    clothing_store: {
      label: "Clothing store",
      partners: [mall, "beauty_salon", "shoe_store"],
    },
    hotel: {
      label: "Hotel",
      partners: ["restaurant", "arts_and_entertainment", office],
    },
    child_care_and_day_care: {
      label: "Daycare",
      partners: [office, "school", "college_university"],
    },
    veterinarian: {
      label: "Veterinary clinic",
      partners: ["pet_store", "pet_groomer"],
    },
  };
export const commercialRoots = new Set([
  "services_and_business",
  "health_care",
  "shopping",
  "food_and_drink",
  "lifestyle_services",
  "sports_and_recreation",
  "arts_and_entertainment",
  "lodging",
]);
export function matches(p: Place, cat: string) {
  return p.category === cat || p.basic === cat || p.tags.includes(cat);
}
export function role(p: Place, cat: string) {
  if (matches(p, cat)) return "Competitor";
  if (categories[cat].partners.some((tag) => matches(p, tag)))
    return "Complementary";
  return "Other";
}

// A category with no override receives unit weight. Multiple matches use the highest value.
export const partnerImportance: Record<string, number> = {};
