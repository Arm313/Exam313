# SmartExam

SmartExam-ը առցանց քննությունների հարթակ է։ Դասախոսները կարող են կազմակերպել առարկաներ ու թեստեր, կառավարել հարցերը և խմբերը, իսկ ուսանողները՝ հանձնել թեստերը։ Գլխավոր ադմինը կառավարում է դասախոսների հաշիվները և դիտում հարթակի ընդհանուր տվյալները։

## Հնարավորություններ

- Դասախոսների, գլխավոր ադմինի և ուսանողների առանձին աշխատանքային հոսքեր։
- Դասընթացների և առարկաների կազմակերպում, հարցերի ներմուծում ու արտահանում Excel ձևաչափով։
- Թեստերի հղումների ստեղծում, ժամանակի և անցողիկ շեմի կարգավորում։
- Արդյունքների դիտում, ֆիլտրում, արտահանում և էջավորում։
- Ամսաթվերի ցուցադրում օր/ամիս/տարի ձևաչափով։

## Տեխնոլոգիաներ

- Frontend՝ React 18 և Vite։
- Backend՝ Node.js և Express։
- Տվյալների բազա՝ PostgreSQL։

## Պահանջներ

- Node.js և npm։
- Գործարկվող PostgreSQL տվյալների բազա։

## Տեղային գործարկում

### 1. Կարգավորել միջավայրը

PowerShell-ում՝ նախագծի արմատային թղթապանակից.

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Խմբագրեք `backend\.env` ֆայլը՝ սահմանելով `DATABASE_URL`-ը ձեր PostgreSQL տվյալների բազայի հասցեով, `JWT_SECRET`-ը և `ADMIN_PASSWORD`-ը։ Առաջին գործարկման ժամանակ դատարկ բազայի համար ստեղծվում է գլխավոր ադմինի `admin` հաշիվը, որի գաղտնաբառը վերցվում է `ADMIN_PASSWORD`-ից (առնվազն 8 նիշ)։ Գաղտնի արժեքները մի՛ տեղադրեք Git-ում և մի՛ տարածեք։

`frontend\.env`-ում տեղային աշխատանքի համար API հասցեն պետք է լինի՝

```dotenv
VITE_API_URL=http://localhost:4000/api
```

Backend-ի `.env.example` ֆայլում `FRONTEND_ORIGIN`-ը տեղային աշխատանքի համար սահմանեք `http://localhost:5173`։

### 2. Տեղադրել կախվածությունները

Բացեք երկու PowerShell պատուհան կամ տերմինալ։

Առաջինում՝

```powershell
Set-Location backend
npm install
npm run dev
```

Երկրորդում՝

```powershell
Set-Location frontend
npm install
npm run dev
```

Կայքը հասանելի կլինի Vite-ի ցուցադրած հասցեով (սովորաբար `http://localhost:5173`)։ Backend-ի առողջության ստուգման հասցեն է `http://localhost:4000/api/health`։

## Production build

```powershell
Set-Location frontend
npm run build
```

Տեղակայման ժամանակ frontend-ի `VITE_API_URL`-ը սահմանեք ձեր backend-ի `/api` հասցեով։ Backend-ում սահմանեք ճիշտ `DATABASE_URL`, ուժեղ `JWT_SECRET` և frontend-ի դոմեյնը՝ `FRONTEND_ORIGIN`-ում։

## Փաստաթղթեր

- [Frontend-ի ուղեցույց](frontend/README.md)
- [Backend-ի ուղեցույց](backend/README.md)
