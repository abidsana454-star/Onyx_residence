# Developer Notes — Week 15 (24–31 Dec 2026) · Roman Urdu

**24 Dec — Favorites ✅**
Favourites ka page, header mein counter, aur browser ke tabs ke beech sync.
Favourites browser mein save hote hain. Sign-in ke baad mit jaane wala bug theek kiya.
Tests 8/8: refresh aur sign-in ke baad bhi favourites bache rehte hain.

**26 Dec — Eye icon → facade par unit dhoondna ✅**
👁 sahi view kholta hai (Villa / Tower / 3D Site) aur unit ka floor highlight karta hai.
Woh angle chunta hai jahan floor sab se bara dikhe.
Tests 18/18: har section mein kaam karta hai.

**28 Dec — Facade par filter highlight ✅**
Filter se match hone wale floors roshan rehte hain, baqi sab dim ho jata hai.
Render aur 3D Site dono mein, foran update hota hai.
Tests 8/8.

**29 Dec — Two-way hover sync ✅**
Card par mouse le jaane se uska floor outline hota hai, aur floor par mouse le jaane se us ke cards roshan hote hain.
Chhota Zustand store use kiya, is liye sirf badalne wali cheez dobara banti hai, koi atak nahi.
Tests 6/6.

**30 Dec — Analytics (PostHog) 🟡**
Filters, unit views, locate aur favourites track hote hain. Koi personal data nahi jaata.
SDK saare 8 events bhejta hai, test server par check kiya.
Baqi: hamari PostHog key.

**31 Dec — Wrap-up 🟡**
Saare tests pass (backend 128/128, browser tests, production build).
526 units ke saath bhi smooth.
Baqi: PM ka demo aur approval.
