export const PROVIDER_OPTIONS=['all','Netflix','Disney+','Prime Video','HBO Max','Apple TV'];

// The single Apple TV control includes the direct subscription and the store.
// Preserve source names and monetization kinds when displaying the actual offers.
export function providerFamily(name){
 const value=typeof name==='string'?name.trim():'';
 return /^(?:apple\s*tv(?:\s*(?:\+|plus|store))?|apple\s+itunes|itunes)$/i.test(value)?'Apple TV':value;
}
export function matchesProvider(offer,selected='all'){
 return selected==='all'||(selected==='Apple TV'?providerFamily(offer.provider)==='Apple TV':offer.provider===selected);
}
