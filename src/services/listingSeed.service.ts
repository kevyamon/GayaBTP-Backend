import { Types } from 'mongoose';
import { Listing } from '../models/listing.model';
import { AuditLog } from '../models/auditLog.model';
import { socketService } from './socket.service';

export interface SeedListingsResult {
  listings: number;
}

const DEFAULT_LISTINGS = [
  {
    title: 'Terrain viabilisé 500 m² avec ACD en bordure de voie principale',
    description:
      'Magnifique parcelle plate, bornée et approuvée par le Ministère. Zone résidentielle haut standing en plein essor, idéale pour villa duplex.',
    propertyType: 'terrain_nu' as const,
    priceFCFA: 22000000,
    surfaceM2: 500,
    city: 'Abidjan',
    district: 'Bingerville',
    neighborhood: 'Feh Kessé',
    titleType: 'ACD' as const,
    coordinates: { lat: 5.3562, lng: -3.8924 },
    images: [
      'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=800&q=80',
    ],
    status: 'published' as const,
  },
  {
    title: 'Parcelle commerciale de 1 200 m² avec ACD Global',
    description:
      'Emplacement stratégique de premier choix pour siège d’entreprise, clinique ou résidence hôtelière. Accès goudronné direct.',
    propertyType: 'terrain_nu' as const,
    priceFCFA: 85000000,
    surfaceM2: 1200,
    city: 'Abidjan',
    district: 'Cocody',
    neighborhood: 'Angré 8ème Tranche',
    titleType: 'ACD' as const,
    coordinates: { lat: 5.3855, lng: -3.9851 },
    images: [
      'https://images.unsplash.com/photo-1628744448840-55bdb2497bd4?auto=format&fit=crop&w=800&q=80',
    ],
    status: 'published' as const,
  },
  {
    title: 'Terrain résidentiel 600 m² — Vue Lagune avec CMP Notarié',
    description:
      'Quartier sécurisé et paisible. Raccordements CIE et SODECI disponibles immédiatement. Dossier technique certifié par géomètre expert.',
    propertyType: 'terrain_nu' as const,
    priceFCFA: 45000000,
    surfaceM2: 600,
    city: 'Grand-Bassam',
    district: 'Rosiers',
    neighborhood: 'Zone Bvd Est',
    titleType: 'CMP' as const,
    coordinates: { lat: 5.2078, lng: -3.7389 },
    images: [
      'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=800&q=80',
    ],
    status: 'published' as const,
  },
  {
    title: 'Villa Duplex 5 Pièces Neuve — Clé en Main avec ACD',
    description:
      'Standing contemporain, finitions soignées par architecte BTP agréé. Piscine privée, garage 2 véhicules, groupe électrogène.',
    propertyType: 'maison' as const,
    priceFCFA: 120000000,
    surfaceM2: 400,
    city: 'Abidjan',
    district: 'Cocody',
    neighborhood: 'Riviera 4 M’Pouto',
    titleType: 'ACD' as const,
    coordinates: { lat: 5.3412, lng: -3.9534 },
    images: [
      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
    ],
    status: 'published' as const,
  },
];

class ListingSeedService {
  async seedDefaultListings(
    adminUserId: string,
    adminEmail: string
  ): Promise<SeedListingsResult> {
    const existingCount = await Listing.countDocuments();
    if (existingCount > 0) {
      return { listings: 0 };
    }

    const now = new Date();
    const ownerId = new Types.ObjectId(adminUserId);

    await Listing.insertMany(
      DEFAULT_LISTINGS.map((item, idx) => ({
        ...item,
        ownerId,
        publishedAt: new Date(now.getTime() - idx * 86400000),
      }))
    );

    await AuditLog.create({
      actor: { userId: ownerId, email: adminEmail, role: 'admin' },
      action: 'admin_seeded_default_listings',
      resource: 'listing',
      metadata: { count: DEFAULT_LISTINGS.length },
    });
    socketService.emitListingsUpdated('seeded');

    return { listings: DEFAULT_LISTINGS.length };
  }
}

export const listingSeedService = new ListingSeedService();
