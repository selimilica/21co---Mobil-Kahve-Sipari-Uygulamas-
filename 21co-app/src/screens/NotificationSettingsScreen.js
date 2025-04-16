import React, { useState, useEffect } from 'react';
import { View, Text, Switch, StyleSheet, ActivityIndicator } from 'react-native';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig';
import { Ionicons } from '@expo/vector-icons';

const NotificationSettingsScreen = () => {
  const [settings, setSettings] = useState({
    orderReady: true,
    orderDelayed: true,
    orderCancelled: true,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) return;

      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        if (userData.notificationSettings) {
          setSettings(userData.notificationSettings);
        }
      }
      setLoading(false);
    } catch (error) {
      console.error('Bildirim ayarları yüklenirken hata:', error);
      setLoading(false);
    }
  };

  const handleToggle = async (key) => {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) return;

      const newSettings = {
        ...settings,
        [key]: !settings[key],
      };

      await updateDoc(doc(db, 'users', userId), {
        notificationSettings: newSettings,
      });

      setSettings(newSettings);
    } catch (error) {
      console.error('Bildirim ayarı güncellenirken hata:', error);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2C3E50" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="checkmark-circle-outline" size={24} color="#27AE60" />
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>Sipariş Hazır Bildirimi</Text>
              <Text style={styles.settingDescription}>
                Siparişiniz hazır olduğunda bildirim alın
              </Text>
            </View>
          </View>
          <Switch
            value={settings.orderReady}
            onValueChange={() => handleToggle('orderReady')}
            trackColor={{ false: '#E0E0E0', true: '#AED6F1' }}
            thumbColor={settings.orderReady ? '#3498DB' : '#F5F5F5'}
          />
        </View>

        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="time-outline" size={24} color="#F39C12" />
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>Gecikme Bildirimi</Text>
              <Text style={styles.settingDescription}>
                Siparişiniz geciktiğinde bildirim alın
              </Text>
            </View>
          </View>
          <Switch
            value={settings.orderDelayed}
            onValueChange={() => handleToggle('orderDelayed')}
            trackColor={{ false: '#E0E0E0', true: '#AED6F1' }}
            thumbColor={settings.orderDelayed ? '#3498DB' : '#F5F5F5'}
          />
        </View>

        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="close-circle-outline" size={24} color="#E74C3C" />
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>İptal Bildirimi</Text>
              <Text style={styles.settingDescription}>
                Siparişiniz iptal edildiğinde bildirim alın
              </Text>
            </View>
          </View>
          <Switch
            value={settings.orderCancelled}
            onValueChange={() => handleToggle('orderCancelled')}
            trackColor={{ false: '#E0E0E0', true: '#AED6F1' }}
            thumbColor={settings.orderCancelled ? '#3498DB' : '#F5F5F5'}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  section: {
    backgroundColor: '#FFFFFF',
    marginTop: 20,
    marginHorizontal: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F5',
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 16,
  },
  settingText: {
    marginLeft: 16,
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
  },
  settingDescription: {
    fontSize: 14,
    color: '#7F8C8D',
    marginTop: 4,
  },
});

export default NotificationSettingsScreen; 