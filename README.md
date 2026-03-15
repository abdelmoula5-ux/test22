# QuizAzure — Node.js sur Azure Web App

## Structure
```
quiz-azure/
├── server.js              ← Point d'entrée (démarre même sans DB)
├── package.json
├── .env.example
├── src/
│   ├── models/db.js       ← Azure SQL connection
│   └── routes/
│       ├── quiz.js        ← Endpoints quiz
│       ├── admin.js       ← Création/gestion quiz
│       ├── participant.js ← Score & leaderboard
│       └── results.js     ← Résultats + CSV + webhook
├── public/                ← Frontend SPA
│   ├── index.html
│   ├── css/app.css
│   └── js/app.js
└── .github/workflows/
    └── azure-deploy.yml   ← CI/CD automatique
```

---

## Déploiement Azure (étapes exactes)

### 1 — Configurer les App Settings dans Azure Portal

Dans ton Web App Azure → **Configuration** → **Application settings**, ajoute :

| Clé | Valeur |
|-----|--------|
| `DB_SERVER` | `ton-serveur.database.windows.net` |
| `DB_NAME` | `QuizDB` |
| `DB_USER` | `quizadmin` |
| `DB_PASSWORD` | `TonMotDePasse!` |
| `SESSION_SECRET` | n'importe quelle string longue |
| `ADMIN_TOKEN` | ton token secret admin |
| `NODE_ENV` | `production` |
| `WEBSITE_NODE_DEFAULT_VERSION` | `~20` |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `true` |

Clique **Save** et **Continue**.

### 2 — GitHub Actions (Publish Profile)

1. Azure Portal → ton Web App → **Get publish profile** (bouton en haut)
2. Télécharge le fichier `.PublishSettings`
3. GitHub → ton repo → **Settings** → **Secrets and variables** → **Actions**
4. Crée un secret nommé exactement : `AZURE_WEBAPP_PUBLISH_PROFILE`
5. Colle le contenu du fichier `.PublishSettings` comme valeur

### 3 — Push

```bash
git add .
git commit -m "fix: clean deploy"
git push origin main
```

Le CI/CD se lance automatiquement → ✅ déployé sur Azure.

---

## Tester en local

```bash
cp .env.example .env
# Remplir .env avec tes vraies valeurs
npm install
npm run dev
# → http://localhost:3000
```

L'app démarre **même sans DB** — tu verras un message d'erreur dans l'UI
au lieu d'un crash. Configure DB_* pour activer toutes les fonctions.

---

## Créer un quiz via API

```bash
curl -X POST https://TON-APP.azurewebsites.net/api/admin/quiz \
  -H "Content-Type: application/json" \
  -H "x-admin-token: TON_ADMIN_TOKEN" \
  -d '{
    "title": "Quiz Azure Fundamentals",
    "description": "Teste tes connaissances Azure",
    "questions": [
      {
        "text": "Quel service Azure gère l autoscaling ?",
        "options": ["App Service Plan","Azure Functions","AKS","Azure VM"],
        "correctIdx": 0
      },
      {
        "text": "Quel port utilise Azure SQL par défaut ?",
        "options": ["3306","5432","1433","27017"],
        "correctIdx": 2
      }
    ]
  }'
```

Puis active le quiz :
```bash
curl -X PATCH https://TON-APP.azurewebsites.net/api/admin/quiz/QUIZ_ID/activate \
  -H "Content-Type: application/json" \
  -H "x-admin-token: TON_ADMIN_TOKEN" \
  -d '{"active": true}'
```

---

## Endpoints API

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/health` | Health check Azure |
| GET | `/api/quiz` | Liste quiz actifs |
| GET | `/api/quiz/:id` | Détail quiz |
| POST | `/api/quiz/:id/join` | Rejoindre |
| POST | `/api/quiz/:id/answer` | Répondre |
| GET | `/api/results/:id` | Résultats JSON |
| GET | `/api/results/:id/export` | Export CSV |
| POST | `/api/admin/quiz` | Créer quiz |
| PATCH | `/api/admin/quiz/:id/activate` | Activer |
