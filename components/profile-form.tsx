import { saveProfile } from "@/app/actions";
import { ActionForm,Submit } from "./action-form";
import { LocationField } from "./location";
type Profile={username:string|null;display_name:string;bio:string;location_id:string|null;wishlist_public:boolean};
type Settings={location_id:string|null;genres:string[];languages:string[];interests:string;email_categories:string[];nearby_wishlist:boolean};
export function ProfileForm({profile,settings,onboarding}:{profile:Profile;settings:Settings;onboarding:boolean}) {
  return <ActionForm action={saveProfile} upload={{field:"avatar",bucket:"avatars",max:1}}>
    <div className="grid2">
      <label className="field">Display name<input name="display_name" defaultValue={profile.display_name} maxLength={80} required/></label>
      <label className="field">Username<input name="username" defaultValue={profile.username??""} autoCapitalize="none" pattern="[a-zA-Z0-9_]{3,24}" placeholder="e.g. kathmandureader" required/></label>
    </div>
    <label className="field">Bio<textarea name="bio" defaultValue={profile.bio} maxLength={500}/></label>
    <label className="field">Profile photo<input type="file" name="avatar" accept="image/jpeg,image/png,image/webp"/></label>
    <LocationField initial={settings.location_id??""}/>
    <p className="muted">Bookleu saves the neighborhood you confirm. GPS coordinates stay in your browser.</p>
    <div className="grid2"><label className="field">Preferred genres<input name="genres" placeholder="Fiction, history" defaultValue={settings.genres.join(", ")}/></label>
    <label className="field">Preferred languages<input name="languages" placeholder="eng, nep" defaultValue={settings.languages.join(", ")}/></label></div>
    <label className="field">Reading interests<textarea name="interests" maxLength={500} defaultValue={settings.interests}/></label>
    <label className="choice"><input type="checkbox" name="public_location" defaultChecked={!!profile.location_id}/> Show my neighborhood on my public profile</label>
    <label className="choice"><input type="checkbox" name="public_wishlist" defaultChecked={profile.wishlist_public}/> Make my wishlist public</label>
    {!onboarding&&<><input type="hidden" name="preferences" value="yes"/><h3>Email notifications</h3>
    <div className="cluster">{["request","transaction","message","social","wishlist"].map(x=><label className="choice" key={x}><input type="checkbox" name="email" value={x} defaultChecked={settings.email_categories.includes(x)}/>{x}</label>)}</div>
    <label className="choice"><input type="checkbox" name="nearby_wishlist" defaultChecked={settings.nearby_wishlist}/> Notify me when a wishlist book is available nearby</label></>}
    <Submit>{onboarding?"Finish setup":"Save settings"}</Submit>
  </ActionForm>;
}
