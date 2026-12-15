# Frontend

SmartExam-ի frontend-ը React 18 հավելված է, որը կառուցվում և գործարկվում է Vite-ով։

## Կարգավորում

Նախագծի արմատից պատճենեք միջավայրի օրինակելի ֆայլը՝

```powershell
Copy-Item frontend\.env.example frontend\.env
```

Սահմանեք `VITE_API_URL`-ը։ Տեղային backend-ի լռելյայն հասցեն է՝

```dotenv
VITE_API_URL=http://localhost:4000/api
```

## Գործարկում և build

```powershell
Set-Location frontend
npm install
npm run dev
```

Արտադրական build ստեղծելու համար՝

```powershell
npm run build
```

Build-ը ստեղծվում է `frontend/dist` թղթապանակում։ Տեղային ստուգման համար build-ը կարելի է մատուցել `npm run preview` հրամանով։
