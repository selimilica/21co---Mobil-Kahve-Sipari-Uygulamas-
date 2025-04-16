import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { doc, setDoc, collection, addDoc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';

// Bildirimlerin ön planda nasıl gösterileceğini ayarla
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// Bildirim izni iste ve token al
export const registerForPushNotificationsAsync = async (userId) => {
  let token;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  if (Device.isDevice) {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    
    if (finalStatus !== 'granted') {
      console.log('Bildirim izni alınamadı!');
      return;
    }

    // Token al
    token = (await Notifications.getExpoPushTokenAsync()).data;

    // Token'ı Firestore'a kaydet
    if (userId && token) {
      try {
        const userRef = doc(db, 'users', userId);
        await setDoc(userRef, { pushToken: token }, { merge: true });
        console.log('Push token Firestore\'a kaydedildi');
      } catch (error) {
        console.error('Push token kaydedilirken hata:', error);
      }
    }
  } else {
    console.log('Fiziksel cihaz gerekli');
  }

  return token;
};

// Bildirim gönder
export const sendPushNotification = async (pushToken, title, body, data = {}) => {
  try {
    const message = {
      to: pushToken,
      sound: 'default',
      title,
      body,
      data,
    };

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    });

    const responseData = await response.json();
    return responseData;
  } catch (error) {
    console.error('Bildirim gönderilirken hata:', error);
    throw error;
  }
};

// Bildirim geçmişini kaydet
export const saveNotificationHistory = async (userId, orderId, status, title, body) => {
  try {
    const notificationsRef = collection(db, 'notifications');
    await addDoc(notificationsRef, {
      userId,
      orderId,
      status,
      title,
      body,
      timestamp: new Date(),
    });
    console.log('Bildirim geçmişi kaydedildi');
  } catch (error) {
    console.error('Bildirim geçmişi kaydedilirken hata:', error);
  }
};

// Sipariş durumuna göre bildirim gönder
export const sendOrderStatusNotification = async (userId, orderId, status) => {
  try {
    // Kullanıcının bilgilerini al
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    const userData = userDoc.data();
    const pushToken = userData?.pushToken;
    const notificationSettings = userData?.notificationSettings || {
      ready: true,
      cancelled: true,
      delayed: true
    };

    // Push token yoksa veya ilgili bildirim ayarı kapalıysa gönderme
    if (!pushToken || !notificationSettings[status]) {
      console.log(`Bildirim gönderilmedi - Token: ${!pushToken}, Ayar kapalı: ${!notificationSettings[status]}`);
      return;
    }

    let title, body;

    switch (status) {
      case 'ready':
        title = 'Sipariş Hazır!';
        body = 'Kahveni almaya gelebilirsin ☕';
        break;
      case 'cancelled':
        title = 'Sipariş İptal Edildi';
        body = 'Üzgünüz, sipariş iptal edildi.';
        break;
      case 'delayed':
        title = 'Sipariş Gecikti';
        body = 'Siparişin biraz gecikecek, sabrın için teşekkürler.';
        break;
      default:
        return;
    }

    // Bildirimi gönder
    await sendPushNotification(pushToken, title, body, { orderId, status });

    // Bildirim geçmişini kaydet
    await saveNotificationHistory(userId, orderId, status, title, body);

  } catch (error) {
    console.error('Sipariş durumu bildirimi gönderilirken hata:', error);
    throw error;
  }
}; 