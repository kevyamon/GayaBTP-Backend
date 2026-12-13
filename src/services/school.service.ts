import { Types, FilterQuery } from 'mongoose';
import { School, ISchool, SchoolStatus } from '../models/school.model';
import { AppError } from '../utils/appError';
import { socketService } from './socket.service';

export interface QuerySchoolsInput {
  city?: string;
  specialty?: string;
  search?: string;
  page: number;
  limit: number;
}

interface PaginatedSchoolsResult {
  schools: Partial<ISchool>[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

class SchoolService {
  async getSchools(filters: QuerySchoolsInput): Promise<PaginatedSchoolsResult> {
    const query: FilterQuery<ISchool> = { status: 'published' };

    if (filters.city) {
      query.city = new RegExp(`^${filters.city.trim()}$`, 'i');
    }

    if (filters.specialty) {
      query.specialties = filters.specialty;
    }

    if (filters.search) {
      const searchRegex = new RegExp(filters.search.trim(), 'i');
      query.$or = [
        { name: searchRegex },
        { description: searchRegex },
        { address: searchRegex },
      ];
    }

    const skip = (filters.page - 1) * filters.limit;

    const [schools, total] = await Promise.all([
      School.find(query)
        .sort({ name: 1 })
        .skip(skip)
        .limit(filters.limit)
        .lean() as unknown as Partial<ISchool>[],
      School.countDocuments(query),
    ]);

    return {
      schools,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit) || 1,
      },
    };
  }

  async getAdminSchools(filters: {
    page: number;
    limit: number;
    status?: SchoolStatus;
    search?: string;
  }): Promise<PaginatedSchoolsResult> {
    const query: FilterQuery<ISchool> = {};
    if (filters.status) {
      query.status = filters.status;
    }
    if (filters.search) {
      const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escaped, 'i');
      query.$or = [
        { name: searchRegex },
        { city: searchRegex },
        { address: searchRegex },
      ];
    }

    const skip = (filters.page - 1) * filters.limit;
    const [schools, total] = await Promise.all([
      School.find(query)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(filters.limit)
        .lean() as unknown as Partial<ISchool>[],
      School.countDocuments(query),
    ]);

    return {
      schools,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit) || 1,
      },
    };
  }

  async getSchoolById(id: string): Promise<ISchool> {
    if (!Types.ObjectId.isValid(id)) {
      throw AppError.badRequest('Identifiant d etablissement invalide.');
    }

    const school = await School.findById(id).lean();
    if (!school || school.status === 'archived') {
      throw AppError.notFound('Etablissement introuvable.');
    }

    return school as unknown as ISchool;
  }

  async submitPublicSchool(input: Partial<ISchool>): Promise<ISchool> {
    const cleanName = (input.name || '').trim();
    const existing = await School.findOne({
      name: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    }).lean();
    if (existing) {
      throw AppError.conflict('Cet établissement est déjà enregistré ou en cours de validation.');
    }

    const school = await School.create({
      ...input,
      name: cleanName,
      status: 'pending',
    });

    socketService.emitContentUpdated('schools', 'submitted', school._id.toString());
    return school;
  }

  async createSchool(input: Partial<ISchool>): Promise<ISchool> {
    const school = await School.create({
      ...input,
      status: input.status || 'published',
    });
    socketService.emitContentUpdated('schools', 'created', school._id.toString());
    return school;
  }

  async updateSchool(id: string, input: Partial<ISchool>): Promise<ISchool> {
    if (!Types.ObjectId.isValid(id)) {
      throw AppError.badRequest('Identifiant d etablissement invalide.');
    }

    const school = await School.findByIdAndUpdate(
      id,
      { $set: input },
      { new: true, runValidators: true }
    );

    if (!school) {
      throw AppError.notFound('Etablissement introuvable.');
    }

    socketService.emitContentUpdated('schools', 'updated', id);
    return school;
  }

  async deleteSchool(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw AppError.badRequest('Identifiant d etablissement invalide.');
    }

    const deleted = await School.findByIdAndDelete(id);
    if (!deleted) {
      throw AppError.notFound('Etablissement introuvable.');
    }
    socketService.emitContentUpdated('schools', 'deleted', id);
  }
}

export const schoolService = new SchoolService();
