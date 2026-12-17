import apiClient from './apiClient';
import API_ROUTES from '../redux/endPoints/endPoints';

export type LifeProfileSection =
  | 'personal'
  | 'documents'
  | 'health'
  | 'vaccination'
  | 'interests';

export interface LifeProfileQueryParams {
  view?: 'summary' | 'full' | string;
  section?: LifeProfileSection;
  documentId?: string;
  tab?: 'vaccines' | 'growth' | 'milestones' | string;
  vaccineId?: string;
}

export interface LifeProfileResponse<T = any> {
  success?: boolean;
  message?: string;
  data?: T;
  [key: string]: any;
}

const lifeProfileServices = {
  /**
   * Universal Life Profile GET API:
   * GET /api/v1/family/members/:memberId/life-profile
   * Accepts query: ?view=summary, ?view=full or ?section=personal|documents|health|vaccination|interests
   */
  getLifeProfile: async <T = any>(
    memberId: string,
    params?: LifeProfileQueryParams
  ): Promise<LifeProfileResponse<T>> => {
    try {
      const endpoint = API_ROUTES.FAMILY_MEMBER_LIFE_PROFILE(memberId, params);
      const response = await apiClient.get<LifeProfileResponse<T>>(endpoint);
      return response.data;
    } catch (error: any) {
      throw error;
    }
  },

  /** GET /api/v1/family/members/:memberId/life-profile?view=full */
  getFullProfile: async (memberId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, { view: 'full' });
  },

  /** GET /api/v1/family/members/:memberId/life-profile?view=summary */
  getSummary: async (memberId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, { view: 'summary' });
  },

  /** GET /api/v1/family/members/:memberId/life-profile?section=personal */
  getPersonal: async (memberId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, { section: 'personal' });
  },

  /** GET /api/v1/family/members/:memberId/life-profile?section=documents */
  getDocuments: async (memberId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, { section: 'documents' });
  },

  /** GET /api/v1/family/members/:memberId/life-profile?section=documents&documentId=:documentId */
  getDocumentDetail: async (memberId: string, documentId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, {
      section: 'documents',
      documentId,
    });
  },

  /** DELETE /api/v1/family/documents/:documentId */
  deleteDocument: async (documentId: string) => {
    const endpoint = API_ROUTES.FAMILY_DOCUMENT_DELETE(documentId);
    const response = await apiClient.delete(endpoint);
    return response.data;
  },

  /** GET /api/v1/family/members/:memberId/life-profile?section=health */
  getHealth: async (memberId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, { section: 'health' });
  },

  /** GET /api/v1/family/members/:memberId/life-profile?section=vaccination */
  getVaccination: async (memberId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, { section: 'vaccination' });
  },

  /** GET /api/v1/family/members/:memberId/life-profile?section=interests */
  getInterests: async (memberId: string) => {
    return lifeProfileServices.getLifeProfile(memberId, { section: 'interests' });
  },

  /**
   * Universal Life Profile PATCH API:
   * PATCH /api/v1/family/members/:memberId/life-profile
   * Accepts { personal?: {...}, documents?: [...], health?: {...}, vaccination?: {...}, interests?: {...} }
   */
  updateLifeProfile: async <T = any>(
    memberId: string,
    payload: Record<string, any>
  ): Promise<LifeProfileResponse<T>> => {
    try {
      const endpoint = `family/members/${memberId}/life-profile`;
      const response = await apiClient.patch<LifeProfileResponse<T>>(
        endpoint,
        payload
      );
      return response.data;
    } catch (error: any) {
      throw error;
    }
  },

  /**
   * Update Personal section of Life Profile:
   * PATCH /api/v1/family/members/:memberId/life-profile with { personal: personalData }
   */
  updatePersonalProfile: async (
    memberId: string,
    personalData: Record<string, any>
  ) => {
    return lifeProfileServices.updateLifeProfile(memberId, {
      personal: personalData,
    });
  },

  /**
   * Scan Document & Extract Fields:
   * POST /api/v1/family/members/:memberId/documents/scan
   * Body: FormData (file, backFile, type, skipRead)
   */
  scanDocument: async (
    memberId: string,
    formData: FormData
  ): Promise<any> => {
    try {
      const endpoint = API_ROUTES.FAMILY_MEMBER_SCAN_DOCUMENT(memberId);
      const response = await apiClient.post(endpoint, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error: any) {
      throw error;
    }
  },

  /**
   * Delete Vaccine:
   * DELETE /api/v1/family/vaccines/:vaccineId
   */
  deleteVaccine: async (vaccineId: string): Promise<any> => {
    try {
      const endpoint = API_ROUTES.FAMILY_VACCINE_BY_ID(vaccineId);
      const response = await apiClient.delete(endpoint);
      return response.data;
    } catch (error: any) {
      throw error;
    }
  },

  /**
   * Delete a growth measurement or a Life Profile milestone:
   * DELETE /api/v1/family/growth-milestones/:entryId
   */
  deleteGrowthMilestone: async (entryId: string): Promise<any> => {
    const response = await apiClient.delete(
      API_ROUTES.FAMILY_GROWTH_MILESTONE_BY_ID(entryId),
    );
    return response.data;
  },
};

export default lifeProfileServices;

