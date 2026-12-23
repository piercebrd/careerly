# Careerly

Espace privé de recherche d’emploi pour une candidate et une ou deux personnes qui l’accompagnent. Interface en français, documents en français ou en anglais.

## Essayer sur le Mac

Avec Node 22.14 ou plus récent, depuis le dossier du projet, lancez `npm run dev` puis ouvrez [Careerly](http://127.0.0.1:3000). Sur une nouvelle machine, commencez par `npm ci`. Pour les tests automatisés, voir [AGENTS.md](AGENTS.md).

Sans `SUPABASE_URL`, le serveur de développement utilise des exemples fictifs persistants dans `.local/careerly.db`. Ce mode sans connexion est réservé à votre machine. Ne l’exposez jamais sur le réseau. La production exige Supabase et démarre avec un profil vide. Aucune donnée locale n’est transférée automatiquement.

## Première candidature

1. Dans **Réglages**, définissez les postes et la zone. La recherche initiale « Ingénieur biomédical » en France est modifiable. Ajustez les critères, leur importance et le seuil de recommandation.
2. Dans **Profil**, saisissez les faits vérifiables ou importez un PDF texte ou un DOCX de 4 Mo maximum. Vérifiez les champs préremplis localement et cliquez sur **Enregistrer le profil**. Le bouton **Remplir avec l’IA** transmet le texte extrait au fournisseur choisi. Le serveur lit le fichier en mémoire et ne conserve pas l’original.
3. Dans **Offres**, lancez une recherche ou collez le lien et le texte d’une annonce ou d’une alerte. Confirmez le poste et l’entreprise. Marquez la fiche comme vérifiée, ajoutez un commentaire ou ouvrez un ticket avec responsable et échéance.
4. Depuis la fiche, choisissez **CV**, **Lettre**, **Réseau** ou **Entretien**. Sélectionnez la langue. Sans clé API, copiez la consigne dans votre outil habituel et collez sa réponse dans l’éditeur. Le modèle de CV local conserve la langue des champs saisis. La traduction du contenu nécessite une génération ou une révision manuelle.
5. Contrôlez les faits et les coordonnées puis exportez le PDF. Chaque sauvegarde crée une version. Revenez dans l’offre pour sélectionner le CV et la lettre effectivement transmis. Déplacez la carte dans **Candidatures** ou changez son étape dans la fiche.
6. Consultez **Activité** pour retrouver l’auteur des modifications. Les autres sessions se synchronisent toutes les 18 secondes lorsque l’onglet est visible. En cas de conflit, copiez votre brouillon et rouvrez la fiche.
7. Utilisez **Réseau** pour cibler des interlocuteurs et noter les relances. Séparez invitation et suivi par une ligne vide. L’application n’envoie aucune candidature et ne contacte aucun recruteur.

## Déployer sur Vercel

### 1. Créer le projet Supabase

- Choisissez une région européenne proche des utilisateurs. Dans SQL Editor, exécutez une fois [001_careerly.sql](supabase/migrations/001_careerly.sql). La table est protégée par RLS et accessible au serveur avec le rôle de service.
- Dans Authentication, [désactivez les nouvelles inscriptions](https://supabase.com/docs/guides/auth/general-configuration). Dans Users, créez manuellement les deux ou trois comptes avec e-mails confirmés. Utilisez les mêmes adresses dans `ALLOWED_EMAILS`. Ne partagez aucun mot de passe.
- Pour les liens magiques en production, configurez [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) avec un domaine vérifié. Le service de test de Supabase limite les destinataires. Ouvrez le lien dans le navigateur qui l’a demandé.
- Pour [Google OAuth](https://supabase.com/docs/guides/auth/social-login/auth-google), activez Google dans Supabase et recopiez son URL de retour dans le client OAuth Google. Saisissez l’identifiant et le secret Google dans Supabase. Utilisez les mêmes e-mails que ceux des comptes précréés.

### 2. Importer le dépôt

Dans [Vercel](https://vercel.com/new), importez le dépôt privé `piercebrd/careerly`, branche `main`, preset Next.js et racine du dépôt. Gardez les commandes npm du projet. Utilisez Node 22 ou 24. Réservez les clés à la production, avec un projet Supabase distinct pour les prévisualisations si besoin.

### 3. Renseigner les variables

Reprenez les noms de [.env.example](.env.example). En local seulement, copiez ce fichier vers `.env.local`. Aucun secret ne doit être préfixé par `NEXT_PUBLIC_`.

| Variable | Valeur |
| --- | --- |
| APP_URL | Origine publique exacte du déploiement, par exemple `https://mon-careerly.vercel.app`. En développement connecté, `http://127.0.0.1:3000`. |
| SUPABASE_URL | URL du projet Supabase |
| SUPABASE_PUBLISHABLE_KEY | Clé publiable Supabase |
| SUPABASE_SERVICE_ROLE_KEY | Clé secrète serveur Supabase avec droits service_role |
| ALLOWED_EMAILS | Deux ou trois adresses distinctes, séparées par une virgule |
| KEY_ENCRYPTION_SECRET | Exécutez `openssl rand -base64 32` et conservez la valeur dans votre gestionnaire de secrets |
| CRON_SECRET | Exécutez à nouveau `openssl rand -base64 32` pour produire une valeur indépendante |

Déployez puis vérifiez le domaine attribué. Rectifiez `APP_URL` au besoin. Dans Supabase → Authentication → URL Configuration, indiquez cette origine comme Site URL et ajoutez l’URL exacte `https://votre-domaine/api/auth` aux redirections. Redéployez après tout changement de variable. Utilisez toujours le domaine configuré pour ouvrir l’application.

### 4. Activer les intégrations souhaitées

| Fonction | Configuration |
| --- | --- |
| IA | `OPENAI_API_KEY` et/ou `ANTHROPIC_API_KEY` côté serveur. Les clés personnelles saisies dans Réglages, chiffrées en AES-256-GCM, prennent la priorité pour les demandes manuelles. Les automatisations utilisent uniquement les clés partagées. |
| Recherche en France | Pour les recherches manuelles uniquement, configurez `ADZUNA_APP_ID` et `ADZUNA_APP_KEY` via [Adzuna](https://developer.adzuna.com/docs/search). Ajoutez `FT_CLIENT_ID` et `FT_CLIENT_SECRET` uniquement si [France Travail](https://www.data.gouv.fr/dataservices/api-offres-demploi/) vous autorise à utiliser l’API Offres d’emploi à cette fin. |
| Autres offres | [Remotive](https://github.com/remotive-com/remote-jobs-api) est actif sans clé sur le premier métier. Pour des entreprises ciblées, renseignez les identifiants de tableaux publics dans `GREENHOUSE_BOARDS` et `LEVER_BOARDS`. Pour `RSS_FEEDS`, utilisez des URL HTTPS publiques et fiables. Séparez les entrées par des virgules. Utilisez seulement les sources autorisées. |
| Recherche quotidienne et actualités | `TAVILY_API_KEY` active la [recherche Tavily](https://docs.tavily.com/documentation/api-reference/endpoint/search) des annonces publiques indexées sur LinkedIn, Welcome to the Jungle, Indeed et les sites employeurs Ashby, Greenhouse, Lever et SmartRecruiters. Comptez quatre requêtes par recherche active sur les sept derniers jours, plus une requête d’actualités par rapport. Sans clé, les autres flux configurés restent disponibles. Adzuna est exclu du traitement quotidien. |
| E-mail quotidien | `RESEND_API_KEY` et `RESEND_FROM` sur un domaine vérifié puis activez l’envoi dans Réglages. Le résumé et les tickets échus sont envoyés à tous les membres. Ce réglage est indépendant du SMTP d’authentification. |
| Horaire de Paris | Configurez `INNGEST_SIGNING_KEY` et `INNGEST_EVENT_KEY` puis synchronisez `https://votre-domaine/api/inngest` avec [Inngest](https://www.inngest.com/docs/guides/scheduled-functions). Vérifiez la présence de la fonction matin à 8 h Europe/Paris. |

Le rapport quotidien dans **Veille** et le courriel facultatif présentent jusqu’à cinq nouvelles offres au seuil défini dans **Réglages**. Le tri local vérifie les intitulés, les exclusions et les termes du profil enregistré. Les cinq meilleures candidates passent à l’évaluation IA si la clé partagée et le quota le permettent. Le rapport distingue les estimations locales des scores IA. Les extraits indexés peuvent être incomplets ou périmés. Vérifiez le lien avant de postuler. Une recherche à Paris couvre toute l’Île-de-France. Une recherche d’ingénieur biomédical inclut les intitulés anglais et les métiers voisins en santé (application, recherche clinique, affaires réglementaires, validation), hors postes commerciaux. Le rapport indique le nombre d’annonces reçues et les motifs d’exclusion. **Veille → Actualiser** actualise seulement la synthèse du marché.

Le lundi et le jeudi, la tâche du matin examine aussi les offres encore « À étudier ». Careerly marque comme vérifiées les offres pertinentes (biomédical, recherche clinique, e-santé, IA en santé et ingénierie d’application) et passe en « Refusée » les offres clairement hors sujet, notamment Remotive, les postes infirmiers et les postes commerciaux sans lien médical. Les offres ambiguës restent à étudier. Inserm et GE HealthCare sont exclus des nouvelles recherches et recommandations. Chaque changement est visible dans **Activité**.

Sans clé de signature Inngest, [Vercel Cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs) utilise `/api/cron` à 07 h UTC, soit 8 h en hiver ou 9 h en été à Paris, avec la précision de votre forfait. Renseigner la clé Inngest désactive ce traitement de secours. Vérifiez la synchronisation. Désactivez les automatisations dans Réglages pour suspendre les tâches quotidiennes.

### 5. Vérifier la mise en service

1. Testez les deux comptes dans des navigateurs distincts et vérifiez le refus d’une troisième adresse hors liste.
2. Créez une offre fictive, assignez un ticket à l’autre compte et contrôlez l’activité depuis ce compte.
3. Vérifiez les modèles dans Réglages. Pour Claude seul, changez le fournisseur pour chaque tâche. Essayez une génération avec des données fictives et vérifiez le compteur.
4. Lancez **Offres → Rechercher**, puis **Veille → Actualiser**. Vérifiez les messages de source et les journaux du lendemain. Un appel sans authentification à `/api/cron` doit répondre 401.

## Confidentialité et limites

- Les abonnements et la facturation API sont gérés séparément chez [OpenAI](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform) et [Anthropic](https://support.claude.com/en/articles/9876003-why-is-claude-api-usage-billed-separately-from-my-paid-claude-plan). Vérifiez les crédits disponibles. Le plafond de l’application compte les appels, y compris les échecs. Les euros sont une estimation avec vos tarifs moyens. Configurez les limites financières chez les fournisseurs.
- Les générations transmettent les données utiles au fournisseur choisi. Les documents utilisent les coordonnées du profil. Les recherches et actualités transmettent les critères aux services concernés. La recherche Tavily utilise les postes, la zone, le contrat et le télétravail. Le CV reste hors de ces requêtes. Le serveur ne visite pas les URL remontées et ne se connecte ni aux comptes des plateformes ni à la boîte mail.
- Chaque collecte retient jusqu’à 20 offres dédoublonnées et tente jusqu’à cinq évaluations. La zone géographique, le contrat et le salaire influencent le classement selon les informations disponibles. La couverture dépend des sources. Les chiffres de veille décrivent l’échantillon enregistré.
- Un seul espace partagé utilise une ligne JSONB avec contrôle de révision et des lignes séparées pour les clés. Pour un historique volumineux, prévoyez de paginer et de répartir offres et documents dans des tables avant d’atteindre les limites de réponse de l’hébergeur. Sauvegardez la base et la clé de chiffrement séparément. Changer cette clé sans migration oblige à ressaisir les clés personnelles.
- Les modèles PDF ciblent les caractères français et anglais. Les originaux et PDF générés ne sont pas archivés. Le texte et la mise en page de chaque version enregistrée permettent de régénérer le fichier.
