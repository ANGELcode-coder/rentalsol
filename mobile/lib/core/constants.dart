const List<String> kCities = [
  'Douala',
  'Yaoundé',
  'Bamenda',
  'Buea',
  'Limbe',
  'Bafoussam',
  'Kribi',
];

const List<String> kHomeCities = [
  'Douala',
  'Yaoundé',
  'Buea',
  'Limbe',
  'Kribi',
  'Bafoussam',
];

const List<String> kListingTypes = [
  'apartment',
  'flat',
  'studio',
  'house',
  'villa',
  'duplex',
  'furnished',
  'guest_house',
  'commercial',
  'office',
  'shop',
  'land',
  'other',
];

const List<String> kListingStatuses = ['rent', 'sale', 'short', 'long'];

const List<String> kProviderTypes = [
  'janitor',
  'caregiver',
  'chef',
  'driver',
  'errand',
  'travel',
  'administrative',
  'bills',
];

const List<String> kConciergeTypes = [
  'errand',
  'delivery',
  'airport',
  'admin',
  'travel',
  'bill',
];

const List<String> kJobCategories = [
  'hospitality',
  'administration',
  'sales',
  'information_technology',
  'construction',
  'healthcare',
  'domestic',
  'security',
  'transportation',
  'customer_service',
  'other',
];

const List<String> kJobTypes = [
  'full_time',
  'part_time',
  'contract',
  'temporary',
  'internship',
  'remote',
];

const List<String> kRegisterRoles = [
  'client',
  'owner',
  'agent',
  'provider',
  'employer',
];

const List<String> kKycStatuses = ['none', 'pending', 'approved', 'rejected'];

const String kSupportPhone = '+237 681 286 500';
const String kSupportPhoneE164 = '+237681286500';
const String kSupportWhatsApp = '237681286500';
const String kSupportEmail = 'ngohangelzee@gmail.com';

/// Maps bilingual service category keys to canonical provider `type` values.
String providerTypeForCategory(String categoryKey) {
  switch (categoryKey) {
    case 'cleaning':
      return 'janitor';
    case 'caregiving':
      return 'caregiver';
    default:
      return categoryKey;
  }
}

/// Maps a provider type back to the booking `serviceType` used by the API.
String serviceTypeForProvider(String providerType) {
  if (providerType == 'janitor') return 'cleaning';
  return providerType;
}
