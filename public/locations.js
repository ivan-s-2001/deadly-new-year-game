/* Real city landmarks are establishing views; all rooms/actions are fiction.
   One editorial mapping, independent of server room mechanics and settings. */
const location=(id,name)=>Object.freeze({id,name,asset:'scene-location-'+id});
const LOCATIONS=Object.freeze({
 square:location('square','Красная площадь'),
 arcades:location('arcades','Мучной гостиный двор'),
 tower:location('tower','Стоялая · пожарная каланча'),
 station:location('station','Железнодорожный вокзал'),
 exchange:location('exchange','Новая хлебная биржа'),
 'old-bourse':location('old-bourse','Старая хлебная биржа'),
 theatre:location('theatre','Драматический театр'),
 volga:location('volga','Волжская набережная')
});
const MAP=Object.freeze({
 memory:'square',boxes:'arcades',risk:'tower',signal:'tower',unique:'arcades',
 auction:'exchange',estimate:'exchange',logic:'old-bourse',order:'old-bourse',
 sequence:'station',dial:'station',word:'station',receipt:'arcades',bluff:'theatre',route:'volga'
});
export function locationForRoom(room){
 const id=typeof room==='string'?room:room?.id;
 return Object.hasOwn(MAP,id)?LOCATIONS[MAP[id]]:null;
}
