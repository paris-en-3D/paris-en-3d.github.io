import { gpsToMeters } from './paris-data.js';

/**
 * Adresses parisiennes emblématiques (brasseries & bistros par quartier) pour la pause déjeuner conseillée.
 */
export const PARIS_LUNCH_SPOTS = [
  { id: 'bouillon-pigalle', name: 'Bouillon Pigalle', district: '18e • Place Pigalle', lat: 48.8822, lon: 2.3374, specialty: 'Cuisine de bouillon traditionnel • Œufs mayo & bœuf bourguignon', price: '€' },
  { id: 'le-consulat', name: 'Le Consulat', district: '18e • Butte Montmartre', lat: 48.8866, lon: 2.3398, specialty: 'Bistro historique de la Butte • Soupe à l’oignon & confit', price: '€€' },
  { id: 'cafe-de-la-paix', name: 'Café de la Paix', district: '9e • Place de l’Opéra', lat: 48.8709, lon: 2.3318, specialty: 'Grande brasserie Second Empire face au Palais Garnier', price: '€€€' },
  { id: 'bouillon-chartier', name: 'Bouillon Chartier', district: '9e • Grands Boulevards', lat: 48.8719, lon: 2.3431, specialty: 'Salle 1896 classée • Service éclair et cuisine parisienne', price: '€' },
  { id: 'le-nemours', name: 'Le Nemours', district: '1er • Place Colette / Palais-Royal', lat: 48.8632, lon: 2.3360, specialty: 'Terrasse mythique sous les colonnades du Palais-Royal', price: '€€' },
  { id: 'pied-de-cochon', name: 'Au Pied de Cochon', district: '1er • Les Halles / Saint-Eustache', lat: 48.8632, lon: 2.3461, specialty: 'Brasserie iconique des Halles depuis 1947', price: '€€' },
  { id: 'vieux-paris-arcole', name: 'Au Vieux Paris d’Arcole', district: '4e • Île de la Cité', lat: 48.8543, lon: 2.3502, specialty: 'Maison à colombages & glycine à deux pas de Notre-Dame', price: '€€' },
  { id: 'benoit-paris', name: 'Benoit Paris', district: '4e • Hôtel de Ville / Châtelet', lat: 48.8581, lon: 2.3505, specialty: 'Bistro parisien centenaire • Cuisine bourgeoise', price: '€€€' },
  { id: 'chez-janou', name: 'Chez Janou', district: '3e • Marais / Place des Vosges', lat: 48.8569, lon: 2.3672, specialty: 'Bistro provençal culte & mousse au chocolat à la louche', price: '€€' },
  { id: 'brasserie-bofinger', name: 'Brasserie Bofinger', district: '4e • Bastille', lat: 48.8536, lon: 2.3680, specialty: 'Coupole Art nouveau 1864 & spécialités alsaciennes', price: '€€' },
  { id: 'le-procope', name: 'Le Procope', district: '6e • Odéon / Saint-Germain', lat: 48.8530, lon: 2.3389, specialty: 'Plus ancien café-restaurant de Paris (1686)', price: '€€' },
  { id: 'cafe-de-flore', name: 'Café de Flore', district: '6e • Saint-Germain-des-Prés', lat: 48.8540, lon: 2.3326, specialty: 'Terrasse littéraire mythique du boulevard Saint-Germain', price: '€€€' },
  { id: 'brasserie-balzar', name: 'Brasserie Balzar', district: '5e • Sorbonne / Panthéon', lat: 48.8492, lon: 2.3434, specialty: 'Brasserie traditionnelle du Quartier Latin', price: '€€' },
  { id: 'cafe-campana', name: 'Café Campana', district: '7e • Musée d’Orsay', lat: 48.8599, lon: 2.3266, specialty: 'Brasserie au pied de la grande horloge du Musée d’Orsay', price: '€€' },
  { id: 'mini-palais', name: 'Le Mini Palais', district: '8e • Grand Palais', lat: 48.8659, lon: 2.3132, specialty: 'Terrasse à colonnades sur l’avenue Winston-Churchill', price: '€€€' },
  { id: 'cafe-constant', name: 'Bistro de la Rue Cler', district: '7e • Tour Eiffel / Gros-Caillou', lat: 48.8588, lon: 2.3046, specialty: 'Rue piétonne gourmande à quelques minutes de la Tour Eiffel', price: '€€' },
  { id: 'carette-trocadero', name: 'Carette Trocadéro', district: '16e • Place du Trocadéro', lat: 48.8632, lon: 2.2877, specialty: 'Salon de thé & déjeuner parisien face à la Tour Eiffel', price: '€€' },
  { id: 'la-coupole', name: 'La Coupole', district: '14e • Montparnasse', lat: 48.8421, lon: 2.3278, specialty: 'Grande brasserie Art déco légendaire de 1927', price: '€€' },
].map((spot) => ({ ...spot, pos: gpsToMeters(spot.lat, spot.lon) }));
