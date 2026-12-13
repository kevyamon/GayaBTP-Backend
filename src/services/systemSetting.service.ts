import { Types } from 'mongoose';
import { SystemSetting, ISystemSetting } from '../models/systemSetting.model';
import { AuditLog } from '../models/auditLog.model';
import { socketService } from './socket.service';

export interface ContactInfoInput {
  contactAddress?: string;
  contactPhone?: string;
  contactEmail?: string;
  contactWebsite?: string;
  contactWhatsapp?: string;
}

interface PublicConfigResponse {
  isFreeModeEnabled: boolean;
  freeModeBannerMessage: string;
  contactAddress: string;
  contactPhone: string;
  contactEmail: string;
  contactWebsite: string;
  contactWhatsapp: string;
}

class SystemSettingService {
  private cachedSettings: ISystemSetting | null = null;
  private cacheExpiry: number = 0;
  private readonly CACHE_DURATION_MS = 30 * 1000; // 30 secondes de cache en mémoire

  async getSettings(): Promise<ISystemSetting> {
    const now = Date.now();
    if (this.cachedSettings && now < this.cacheExpiry) {
      return this.cachedSettings;
    }

    let settings = await SystemSetting.findOne({ key: 'global_config' });

    if (!settings) {
      settings = await SystemSetting.create({
        key: 'global_config',
        isFreeModeEnabled: true,
        freeModeBannerMessage:
          'Offre de lancement : Toutes les fonctionnalités professionnelles sont actuellement 100% gratuites.',
      });
    }

    this.cachedSettings = settings;
    this.cacheExpiry = now + this.CACHE_DURATION_MS;

    return settings;
  }

  async isFreeModeActive(): Promise<boolean> {
    const settings = await this.getSettings();
    return settings.isFreeModeEnabled;
  }

  async getPublicConfig(): Promise<PublicConfigResponse> {
    const settings = await this.getSettings();
    return {
      isFreeModeEnabled: settings.isFreeModeEnabled,
      freeModeBannerMessage: settings.freeModeBannerMessage,
      contactAddress: settings.contactAddress || 'Abidjan, Cocody Riviera — Côte d’Ivoire',
      contactPhone: settings.contactPhone || '+225 07 00 00 00 00',
      contactEmail: settings.contactEmail || 'contact@gayabtp.ci',
      contactWebsite: settings.contactWebsite || 'https://gayabtp.com',
      contactWhatsapp: settings.contactWhatsapp || '',
    };
  }

  async updateFreeMode(
    adminId: string,
    isFreeModeEnabled: boolean,
    freeModeBannerMessage?: string,
    adminIp?: string,
    adminEmail?: string
  ): Promise<ISystemSetting> {
    const settings = await this.getSettings();

    const oldState = settings.isFreeModeEnabled;
    settings.isFreeModeEnabled = isFreeModeEnabled;
    if (freeModeBannerMessage !== undefined) {
      settings.freeModeBannerMessage = freeModeBannerMessage;
    }
    settings.updatedBy = new Types.ObjectId(adminId);

    await settings.save();

    // Invalidation et rafraîchissement immédiat du cache
    this.cachedSettings = settings;
    this.cacheExpiry = Date.now() + this.CACHE_DURATION_MS;

    // Traçabilité obligatoire dans le journal d'audit
    await AuditLog.create({
      actor: {
        userId: new Types.ObjectId(adminId),
        email: adminEmail,
        role: 'admin',
        ip: adminIp,
      },
      action: 'TOGGLE_FREE_MODE',
      resource: 'SystemSetting',
      resourceId: settings._id.toString(),
      metadata: {
        previousState: oldState,
        newState: isFreeModeEnabled,
        freeModeBannerMessage: settings.freeModeBannerMessage,
      },
    });

    socketService.emitConfigUpdated({
      isFreeModeEnabled: settings.isFreeModeEnabled,
      freeModeBannerMessage: settings.freeModeBannerMessage,
      contactAddress: settings.contactAddress || 'Abidjan, Cocody Riviera — Côte d’Ivoire',
      contactPhone: settings.contactPhone || '+225 07 00 00 00 00',
      contactEmail: settings.contactEmail || 'contact@gayabtp.ci',
      contactWebsite: settings.contactWebsite || 'https://gayabtp.com',
      contactWhatsapp: settings.contactWhatsapp || '',
    });

    return settings;
  }

  async updateContactInfo(
    adminId: string,
    input: ContactInfoInput,
    adminIp?: string,
    adminEmail?: string
  ): Promise<ISystemSetting> {
    const settings = await this.getSettings();

    if (input.contactAddress !== undefined) settings.contactAddress = input.contactAddress.trim();
    if (input.contactPhone !== undefined) settings.contactPhone = input.contactPhone.trim();
    if (input.contactEmail !== undefined) settings.contactEmail = input.contactEmail.trim();
    if (input.contactWebsite !== undefined) settings.contactWebsite = input.contactWebsite.trim();
    if (input.contactWhatsapp !== undefined) settings.contactWhatsapp = input.contactWhatsapp.trim();
    settings.updatedBy = new Types.ObjectId(adminId);

    await settings.save();

    this.cachedSettings = settings;
    this.cacheExpiry = Date.now() + this.CACHE_DURATION_MS;

    await AuditLog.create({
      actor: {
        userId: new Types.ObjectId(adminId),
        email: adminEmail,
        role: 'admin',
        ip: adminIp,
      },
      action: 'UPDATE_CONTACT_INFO',
      resource: 'SystemSetting',
      resourceId: settings._id.toString(),
      metadata: {
        contactAddress: settings.contactAddress,
        contactPhone: settings.contactPhone,
        contactEmail: settings.contactEmail,
        contactWebsite: settings.contactWebsite,
        contactWhatsapp: settings.contactWhatsapp,
      },
    });

    socketService.emitConfigUpdated({
      isFreeModeEnabled: settings.isFreeModeEnabled,
      freeModeBannerMessage: settings.freeModeBannerMessage,
      contactAddress: settings.contactAddress || 'Abidjan, Cocody Riviera — Côte d’Ivoire',
      contactPhone: settings.contactPhone || '+225 07 00 00 00 00',
      contactEmail: settings.contactEmail || 'contact@gayabtp.ci',
      contactWebsite: settings.contactWebsite || 'https://gayabtp.com',
      contactWhatsapp: settings.contactWhatsapp || '',
    });

    return settings;
  }
}

export const systemSettingService = new SystemSettingService();
