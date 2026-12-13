import { Types } from 'mongoose';
import { VerificationPortal } from '../models/verificationPortal.model';
import { Faq } from '../models/faq.model';
import { School } from '../models/school.model';
import { BlogPost } from '../models/blogPost.model';
import { AuditLog } from '../models/auditLog.model';
import { socketService } from './socket.service';

export interface SeedContentResult {
  portals: number;
  faqs: number;
  schools: number;
  articles: number;
  totalInserted: number;
}

const DEFAULT_PORTALS = [
  {
    name: 'IDUFCI / SIGFU — Identifiant Unique Foncier',
    slug: 'idufci',
    officialEntity: 'Ministère de la Construction, du Logement et de l’Urbanisme (MCLU)',
    url: 'https://sigfu.gouv.ci',
    description: 'Portail officiel digitalisé d’attribution et de suivi de l’Identifiant Unique du Foncier de Côte d’Ivoire (IDUFCI).',
    order: 1,
    isActive: true,
  },
  {
    name: 'Livre Foncier Électronique / DGI',
    slug: 'livre-foncier-dgi',
    officialEntity: 'Direction Générale des Impôts (DGI)',
    url: 'https://www.dgi.gouv.ci',
    description: 'Consultation et vérification de la situation fiscale et juridique des titres fonciers.',
    order: 2,
    isActive: true,
  },
  {
    name: 'Ministère de la Construction (MCLU)',
    slug: 'mclu-officiel',
    officialEntity: 'Gouvernement de Côte d’Ivoire',
    url: 'https://construction.gouv.ci',
    description: 'Portail officiel pour les demandes d’ACD et permis de construire.',
    order: 3,
    isActive: true,
  },
  {
    name: 'Ordre des Géomètres-Experts de Côte d’Ivoire (OGECI)',
    slug: 'ogeci',
    officialEntity: 'Ordre National des Géomètres-Experts',
    url: 'https://www.geometre-expert.ci',
    description: 'Annuaire officiel et tableau de l’Ordre pour identifier les géomètres-experts assermentés.',
    order: 4,
    isActive: true,
  },
];

const DEFAULT_FAQS = [
  {
    question: 'Qu’est-ce que l’ACD et pourquoi est-il indispensable ?',
    answer: 'L’Arrêté de Concession Définitive (ACD) est le seul titre juridique de propriété foncière reconnu en zone urbaine en Côte d’Ivoire.',
    category: 'foncier' as const,
    order: 1,
    status: 'published' as const,
  },
  {
    question: 'Comment obtenir le Badge Vérifié GayaBTP ?',
    answer: 'Rendez-vous sur votre espace professionnel et soumettez votre pièce d’identité (CNI), votre registre de commerce (RCCM) et vos justificatifs techniques.',
    category: 'certification' as const,
    order: 2,
    status: 'published' as const,
  },
  {
    question: 'Puis-je publier une annonce de terrain en tant que particulier ?',
    answer: 'Oui. Tout compte particulier peut publier une annonce immobilière ou foncière en précisant la localisation, la superficie et le type de titre disponible.',
    category: 'immobilier' as const,
    order: 3,
    status: 'published' as const,
  },
  {
    question: 'Quels moyens de paiement sont acceptés pour les abonnements Pro ?',
    answer: 'Les abonnements sont réglables de façon sécurisée via Wave, Orange Money, MTN MoMo, Moov Money ainsi que par carte bancaire Visa/Mastercard via Genius Pay.',
    category: 'paiements' as const,
    order: 4,
    status: 'published' as const,
  },
];

const DEFAULT_SCHOOLS = [
  {
    name: 'INP-HB (Institut National Polytechnique Félix Houphouët-Boigny)',
    city: 'Yamoussoukro',
    district: 'Zone Universitaire',
    address: 'BP 1093 Yamoussoukro',
    phone: '+225 30 64 66 66',
    email: 'contact@inphb.ci',
    website: 'https://inphb.ci',
    specialties: ['Génie Civil', 'Topographie & Géomatique', 'Génie Mécanique', 'Énergétique BTP'],
    description: 'Grande école d’excellence formant les ingénieurs de conception et techniciens supérieurs du BTP et des infrastructures en Côte d’Ivoire.',
    status: 'published' as const,
  },
  {
    name: 'Lycée Technique de Cocody (LTC)',
    city: 'Abidjan',
    district: 'Cocody',
    address: 'Boulevard de l’Université, Cocody',
    phone: '+225 27 22 44 12 34',
    email: 'info@ltc-abidjan.edu.ci',
    specialties: ['Bâtiment & Travaux Publics', 'Dessin d’Architecture', 'Électricité Bâtiment', 'Génie Civil (BT/BTS)'],
    description: 'Établissement public de référence assurant la formation technique secondaire et tertiaire dans les métiers du bâtiment et de la construction.',
    status: 'published' as const,
  },
  {
    name: 'Lycée Professionnel des Métiers du Bâtiment de San-Pédro',
    city: 'San-Pédro',
    district: 'Balmer',
    address: 'Zone Industrielle Portuaire',
    phone: '+225 27 34 71 80 90',
    email: 'lpmb.sanpedro@formation.ci',
    specialties: ['Maçonnerie & Gros Œuvre', 'Plomberie & Fluides', 'Menuiserie Bois & Alu', 'Topographie'],
    description: 'Pôle d’apprentissage technique moderne certifié pour former les ouvriers qualifiés et conducteurs de travaux du littoral ivoirien.',
    status: 'published' as const,
  },
  {
    name: 'École Supérieure des Travaux Publics (ESTP / INP-HB)',
    city: 'Yamoussoukro',
    district: 'Campus Sud',
    address: 'Yamoussoukro Nord',
    phone: '+225 30 64 67 00',
    email: 'estp@inphb.ci',
    specialties: ['Routes & Ouvrages d’Art', 'Hydraulique & Assainissement', 'Urbanisme', 'Gestion de Projets BTP'],
    description: 'Spécialisée dans les grands projets d’infrastructures de transport, de génie hydraulique et d’aménagement du territoire.',
    status: 'published' as const,
  },
  {
    name: 'Lycée Professionnel de Yopougon (LPI)',
    city: 'Abidjan',
    district: 'Yopougon',
    address: 'Yopougon Zone Industrielle',
    phone: '+225 27 23 45 67 89',
    email: 'contact@lpi-yop.ci',
    specialties: ['Génie Civil', 'Construction Métallique', 'Peinture & Finitions', 'Électrotechnique'],
    description: 'Centre de formation industrielle formant des techniciens directement opérationnels sur les chantiers de construction.',
    status: 'published' as const,
  },
  {
    name: 'Centre de Métiers BTP de Bouaké (CFP Bouaké)',
    city: 'Bouaké',
    district: 'Air France 1',
    address: 'Route de Katiola, Bouaké',
    phone: '+225 27 31 63 20 11',
    email: 'cfp.bouake@formation.ci',
    specialties: ['Conducteur d’Engins BTP', 'Topographie & Bornage', 'Maçonnerie Générale', 'Ferronnerie'],
    description: 'Formation professionnelle aux compétences pratiques des chantiers et à la conduite d’engins lourds.',
    status: 'published' as const,
  },
];

const DEFAULT_ARTICLES = [
  {
    title: 'Comprendre l’ACD (Arrêté de Concession Définitive) en Côte d’Ivoire',
    slug: 'comprendre-acd-arrete-concession-definitive-cote-divoire',
    excerpt: 'L’ACD est l’unique titre conférant la pleine propriété foncière en Côte d’Ivoire. Découvrez les 5 étapes clés pour sécuriser votre terrain sans risque.',
    content: `## Qu’est-ce que l’ACD ?\nL’Arrêté de Concession Définitive (ACD) est le document juridique suprême délivré par le Ministère de la Construction, du Logement et de l’Urbanisme (MCLU). Il transforme une détention coutumière en un titre de propriété inattaquable publié au Livre Foncier de la DGI.\n\n### Les 5 étapes indispensables :\n1. **L’Attestation Villageoise & Bornage Contradictoire :** Vérifier que le lotisseur détient une approbation ministérielle du plan de lotissement.\n2. **La Demande de Concession Provisoire (DCP) :** Dépôt du dossier physique ou en ligne sur le guichet unique du foncier.\n3. **Le Bornage Technique par un Géomètre Agréé :** Bornage géoréférencé avec attribution du numéro IDUFCI unique.\n4. **Le Paiement des Droits Fiscaux :** Règlement des droits d’enregistrement et de timbre auprès de la Direction Générale des Impôts (DGI).\n5. **La Signature Ministérielle et Publication :** Émission du livret ACD et inscription formelle à la conservation de la propriété foncière.`,
    coverImage: 'https://images.unsplash.com/photo-1541888946425-d0fbb186156a?auto=format&fit=crop&w=1200&q=80',
    category: 'ACD' as const,
    author: 'Maître Koffi N’Guessan (Juriste Foncier)',
    status: 'published' as const,
    tags: ['acd', 'foncier', 'mclu', 'dgi', 'securite'],
  },
  {
    title: 'Permis de Construire à Abidjan : Guide Pratique et Démarches 2026',
    slug: 'permis-de-construire-abidjan-guide-pratique-demarches',
    excerpt: 'Construire sans permis expose à des amendes et à la démolition. Voici la liste des pièces et le circuit d’approbation du Guichet Unique.',
    content: `## Pourquoi le Permis de Construire est-il Obligatoire ?\nEn République de Côte d’Ivoire, toute construction de bâtiment nécessite l’obtention préalable d’un permis de construire délivré par la commission d’examen des plans du MCLU.\n\n### Pièces constitutives du dossier :\n- Titre de propriété (ACD ou Certificat de Mutation de Propriété CMP).\n- Plans d’architecture signés par un Architecte agréé à l’ONACI.\n- Plans de structure et notes de calcul rédigés par un Ingénieur Génie Civil inscrit à l’OICI.\n- Rapport d’étude de sol géotechnique (laboratoire certifié).\n- Devis descriptif et estimatif des travaux.\n\n### Délais et vérifications :\nLe délai moyen d’instruction au Guichet Unique du Permis de Construire (GUPC) est d’environ 30 à 45 jours calendaires lorsque le dossier est complet.`,
    coverImage: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80',
    category: 'construction' as const,
    author: 'Équipe GayaBTP Architecture',
    status: 'published' as const,
    tags: ['permis de construire', 'gupc', 'onaci', 'btp'],
  },
  {
    title: 'IDUFCI : Tout Savoir sur l’Identifiant Unique du Foncier en Côte d’Ivoire',
    slug: 'idufci-identifiant-unique-foncier-cote-divoire',
    excerpt: 'Comment l’IDUFCI révolutionne la traçabilité des parcelles et empêche la double vente de terrains en Côte d’Ivoire.',
    content: `## La Révolution Numérique du Cadastre Ivoirien\nL’IDUFCI (Identifiant Unique du Foncier de Côte d’Ivoire) est un code alphanumérique unique attribué à chaque parcelle cadastrée par le Système Intégré de Gestion du Foncier Urbain (SIGFU).\n\n### Avantages majeurs pour l’acquéreur :\n- **Fin des litiges de double vente :** Une seule parcelle ne peut être associée qu’à un seul titre et un seul propriétaire légal.\n- **Consultation cartographique instantanée :** Localisation satellite précise avec coordonnées GPS WGS84.\n- **Accélération des transactions notariales :** Les notaires vérifient la validité en temps réel sur la base de données DGI/MCLU.`,
    coverImage: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80',
    category: 'foncier' as const,
    author: 'Ing. Yao Marc (Géomètre-Expert)',
    status: 'published' as const,
    tags: ['idufci', 'sigfu', 'cadastre', 'foncier'],
  },
];

class ContentSeedService {
  async seedDefaultContent(adminUserId: string, adminEmail: string): Promise<SeedContentResult> {
    const result: SeedContentResult = {
      portals: 0,
      faqs: 0,
      schools: 0,
      articles: 0,
      totalInserted: 0,
    };

    if ((await VerificationPortal.countDocuments()) === 0) {
      await VerificationPortal.insertMany(DEFAULT_PORTALS);
      result.portals = DEFAULT_PORTALS.length;
    }

    if ((await Faq.countDocuments()) === 0) {
      await Faq.insertMany(DEFAULT_FAQS);
      result.faqs = DEFAULT_FAQS.length;
    }

    if ((await School.countDocuments()) === 0) {
      await School.insertMany(DEFAULT_SCHOOLS);
      result.schools = DEFAULT_SCHOOLS.length;
    }

    if ((await BlogPost.countDocuments()) === 0) {
      const now = new Date();
      const authorId = Types.ObjectId.isValid(adminUserId)
        ? new Types.ObjectId(adminUserId)
        : undefined;
      await BlogPost.insertMany(
        DEFAULT_ARTICLES.map((article) => ({
          ...article,
          authorId,
          publishedAt: now,
        }))
      );
      result.articles = DEFAULT_ARTICLES.length;
    }

    result.totalInserted = result.portals + result.faqs + result.schools + result.articles;

    if (result.totalInserted > 0) {
      await AuditLog.create({
        actor: {
          userId: Types.ObjectId.isValid(adminUserId) ? new Types.ObjectId(adminUserId) : undefined,
          email: adminEmail,
          role: 'admin',
        },
        action: 'admin_seeded_default_content',
        resource: 'content',
        metadata: { ...result },
      });
      socketService.emitContentUpdated('all', 'seeded');
    }

    return result;
  }
}

export const contentSeedService = new ContentSeedService();
