import React, { useEffect, useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Image
} from 'react-native';
import { 
  auth, 
  db 
} from '../src/firebase/firebaseConfig';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  doc, 
  getDoc, 
  updateDoc 
} from 'firebase/firestore';
import { updateProfile, signOut } from 'firebase/auth';
import OrderCard from '../components/OrderCard';

const ProfileScreen = () => {
  const [pendingOrders, setPendingOrders] = useState([]);
  const [completedOrders, setCompletedOrders] = useState([]);
  const [showCompletedOrders, setShowCompletedOrders] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userData, setUserData] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    phone: ''
  });
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    // Kullanıcı bilgilerini Firestore'dan dinle
    const userDocRef = doc(db, 'users', user.uid);
    const unsubscribeUser = onSnapshot(userDocRef, (docSnapshot) => {
      if (docSnapshot.exists()) {
        const data = docSnapshot.data();
        setUserData(data);
        setFormData({
          name: data.name || '',
          phone: data.phone || ''
        });
      } else {
        // Kullanıcı dökümanı yoksa oluştur
        const newUserData = {
          email: user.email,
          name: user.displayName || '',
          uid: user.uid,
          createdAt: new Date()
        };
        updateDoc(userDocRef, newUserData).catch(error => {
          console.error('Kullanıcı profili oluşturulurken hata:', error);
        });
        setUserData(newUserData);
        setFormData({
          name: newUserData.name || '',
          phone: ''
        });
      }
    }, (error) => {
      console.error('Kullanıcı bilgileri yüklenirken hata:', error);
    });

    // Tüm bekleyen siparişleri dinle
    const pendingOrdersQuery = query(
      collection(db, 'orders'),
      where('status', '==', 'pending'),
      orderBy('timestamp', 'asc')
    );

    // Kullanıcının tamamlanmış siparişlerini dinle
    const completedOrdersQuery = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      where('status', 'in', ['completed', 'cancelled', 'ready']),
      orderBy('timestamp', 'desc')
    );

    // Bekleyen siparişleri dinle
    const unsubscribePending = onSnapshot(pendingOrdersQuery, (snapshot) => {
      console.log('Bekleyen siparişler güncellendi:', snapshot.size, 'sipariş');
      
      const allPendingOrders = [];
      let userOrderPosition = -1;
      let userOrder = null;

      snapshot.forEach((doc) => {
        const data = doc.data();
        console.log('Sipariş detayı:', {
          id: doc.id,
          userId: data.userId,
          status: data.status,
          timestamp: data.timestamp?.toDate()
        });

        const orderData = {
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate() || null
        };

        allPendingOrders.push(orderData);

        // Kullanıcının siparişini bul
        if (data.userId === user.uid) {
          console.log('Kullanıcının siparişi bulundu:', doc.id);
          userOrder = orderData;
          userOrderPosition = allPendingOrders.length - 1;
        }
      });

      console.log('Toplam bekleyen sipariş:', allPendingOrders.length);
      console.log('Kullanıcı sipariş pozisyonu:', userOrderPosition);

      // Kullanıcının bekleyen siparişi varsa, kuyruk bilgilerini hesapla
      if (userOrder) {
        const waitTimeSeconds = (userOrderPosition + 1) * 30;
        const minutes = Math.floor(waitTimeSeconds / 60);
        const seconds = waitTimeSeconds % 60;
        
        userOrder.queuePosition = userOrderPosition + 1;
        userOrder.estimatedWaitTime = `${minutes} dk ${seconds} sn`;
        userOrder.timestamp = userOrder.timestamp?.toLocaleString('tr-TR') || 'Tarih yok';
        
        console.log('Kullanıcı siparişi güncellendi:', {
          queuePosition: userOrder.queuePosition,
          estimatedWaitTime: userOrder.estimatedWaitTime
        });
        
        setPendingOrders([userOrder]);
      } else {
        console.log('Kullanıcının bekleyen siparişi yok');
        setPendingOrders([]);
      }
      setLoading(false);
    }, (error) => {
      console.error('Bekleyen siparişler yüklenirken hata:', error);
      setError('Siparişler yüklenirken bir hata oluştu.');
      setLoading(false);
    });

    // Tamamlanmış siparişleri dinle
    const unsubscribeCompleted = onSnapshot(completedOrdersQuery, (snapshot) => {
      console.log('Tamamlanmış siparişler güncellendi:', snapshot.size, 'sipariş');
      
      const completed = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        console.log('Tamamlanmış sipariş detayı:', {
          id: doc.id,
          status: data.status,
          timestamp: data.timestamp?.toDate(),
          userId: data.userId
        });
        
        completed.push({
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate().toLocaleString('tr-TR') || 'Tarih yok'
        });
      });
      console.log('Tamamlanmış siparişler listesi:', completed);
      setCompletedOrders(completed);
      setLoading(false);
    }, (error) => {
      console.error('Tamamlanmış siparişler yüklenirken hata:', error);
      setError('Siparişler yüklenirken bir hata oluştu.');
      setLoading(false);
    });

    return () => {
      unsubscribeUser();
      unsubscribePending();
      unsubscribeCompleted();
    };
  }, []);

  const handleUpdateProfile = async () => {
    const user = auth.currentUser;
    if (!user) return;

    setUpdating(true);
    try {
      // Form validasyonu
      if (!formData.name.trim()) {
        Alert.alert('Hata', 'İsim alanı boş olamaz.');
        setUpdating(false);
        return;
      }

      // Firestore kullanıcı bilgilerini güncelle
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        updatedAt: new Date()
      });

      // Firebase Auth displayName güncelle
      await updateProfile(user, {
        displayName: formData.name.trim()
      });

      // Güncelleme başarılı, edit modunu kapat
      setEditMode(false);
      Alert.alert('Başarılı', 'Bilgileriniz güncellendi.');
    } catch (error) {
      console.error('Profil güncellenirken hata:', error);
      Alert.alert('Hata', 'Profil güncellenirken bir sorun oluştu. Lütfen tekrar deneyin.');
    } finally {
      setUpdating(false);
    }
  };
  
  const handleLogout = async () => {
    try {
      await signOut(auth);
      Alert.alert('Başarılı', 'Çıkış yapıldı.');
    } catch (error) {
      console.error('Çıkış yapılırken hata:', error);
      Alert.alert('Hata', 'Çıkış yapılırken bir sorun oluştu.');
    }
  };

  const toggleCompletedOrders = () => {
    setShowCompletedOrders(!showCompletedOrders);
  };

  const renderProfileHeader = () => {
    const user = auth.currentUser;
    const displayName = userData?.name || user?.displayName || user?.email?.split('@')[0] || 'Kullanıcı';
    
    return (
      <View style={styles.profileHeader}>
        <View style={styles.avatarContainer}>
          <Image
            source={require('../assets/default-avatar.png')}
            style={styles.avatar}
            defaultSource={require('../assets/default-avatar.png')}
          />
          <Text style={styles.userName}>{displayName}</Text>
          <Text style={styles.userInfo}>{userData?.phone || 'Bilgi Yok'}</Text>
        </View>
      </View>
    );
  };

  const renderProfileInfo = () => {
    if (!userData) return null;

    return (
      <View style={styles.profileContainer}>
        <Text style={styles.sectionTitle}>Hesap Bilgileri</Text>
        <View style={styles.profileInfo}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Ad Soyad:</Text>
            <Text style={styles.infoValue}>{userData.name || 'Belirtilmemiş'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>E-posta:</Text>
            <Text style={styles.infoValue}>{userData.email || 'Bilgi Yok'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Telefon:</Text>
            <Text style={styles.infoValue}>{userData.phone || 'Belirtilmemiş'}</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderProfileForm = () => {
    return (
      <View style={styles.profileContainer}>
        <Text style={styles.sectionTitle}>Profil Bilgilerini Düzenle</Text>
        <View style={styles.formContainer}>
          <Text style={styles.inputLabel}>İsim Soyisim</Text>
          <TextInput
            style={styles.input}
            value={formData.name}
            onChangeText={(text) => setFormData({...formData, name: text})}
            placeholder="İsim Soyisim"
          />
          
          <Text style={styles.inputLabel}>Telefon Numarası</Text>
          <TextInput
            style={styles.input}
            value={formData.phone}
            onChangeText={(text) => setFormData({...formData, phone: text})}
            placeholder="Telefon Numarası"
            keyboardType="phone-pad"
          />
          
          <Text style={styles.inputLabel}>E-posta (Değiştirilemez)</Text>
          <TextInput
            style={[styles.input, styles.disabledInput]}
            value={userData?.email}
            editable={false}
          />
          
          <View style={styles.buttonRow}>
            <TouchableOpacity 
              style={[styles.button, styles.cancelButton]} 
              onPress={() => setEditMode(false)}
              disabled={updating}
            >
              <Text style={styles.buttonText}>İptal</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.button, styles.saveButton]} 
              onPress={handleUpdateProfile}
              disabled={updating}
            >
              {updating ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text style={styles.buttonText}>Kaydet</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const renderActionButtons = () => {
    return (
      <View style={styles.actionButtonsContainer}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={toggleCompletedOrders}
        >
          <Text style={styles.actionButtonText}>Eski Siparişleri Göster</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => setEditMode(true)}
        >
          <Text style={styles.actionButtonText}>Profil Bilgilerini Değiştir</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.logoutButton]}
          onPress={handleLogout}
        >
          <Text style={styles.actionButtonText}>Çıkış Yap</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderOrderSection = (title, orders, emptyMessage) => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {orders.length > 0 ? (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              queuePosition={item.queuePosition}
              estimatedWaitTime={item.estimatedWaitTime}
            />
          )}
          contentContainerStyle={styles.ordersList}
          scrollEnabled={false}
        />
      ) : (
        <Text style={styles.emptyMessage}>{emptyMessage}</Text>
      )}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#FF6B6B" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView>
        {editMode ? renderProfileForm() : (
          <>
            {renderProfileHeader()}
            {renderProfileInfo()}
            {renderOrderSection(
              'Siparişlerim',
              pendingOrders,
              'Aktif siparişiniz bulunmuyor.'
            )}
            {showCompletedOrders && renderOrderSection(
              'Eski Siparişlerim',
              completedOrders,
              'Geçmiş siparişin bulunmamaktadır.'
            )}
            {renderActionButtons()}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    padding: 15,
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  ordersList: {
    padding: 10,
  },
  emptyMessage: {
    textAlign: 'center',
    color: '#7F8C8D',
    fontSize: 16,
    padding: 20,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 10,
    borderRadius: 8,
  },
  errorText: {
    textAlign: 'center',
    color: '#E74C3C',
    fontSize: 16,
    padding: 20,
  },
  // Profil üst kısmı için stiller
  profileHeader: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 20,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EDEDED',
  },
  avatarContainer: {
    alignItems: 'center',
    paddingBottom: 10,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#4A8FE7',
  },
  userName: {
    marginTop: 10,
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  userInfo: {
    marginTop: 5,
    fontSize: 14,
    color: '#7F8C8D',
  },
  // Profil bilgileri için stiller
  profileContainer: {
    backgroundColor: '#FFFFFF',
    marginBottom: 20,
  },
  profileInfo: {
    paddingHorizontal: 15,
    paddingBottom: 15,
  },
  infoRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  infoLabel: {
    flex: 1,
    fontWeight: 'bold',
    color: '#7F8C8D',
  },
  infoValue: {
    flex: 2,
    color: '#2C3E50',
    textAlign: 'right',
  },
  // Form için stiller
  formContainer: {
    padding: 15,
  },
  inputLabel: {
    fontWeight: 'bold',
    color: '#7F8C8D',
    marginBottom: 5,
  },
  input: {
    backgroundColor: '#F8F9FA',
    borderWidth: 1,
    borderColor: '#E1E8ED',
    borderRadius: 5,
    padding: 10,
    marginBottom: 15,
    fontSize: 16,
  },
  disabledInput: {
    backgroundColor: '#EAEAEA',
    color: '#95A5A6',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  button: {
    flex: 1,
    padding: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: '#95A5A6',
    marginRight: 10,
  },
  saveButton: {
    backgroundColor: '#2ECC71',
    marginLeft: 10,
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  // Aksiyon butonları için stiller
  actionButtonsContainer: {
    padding: 15,
    marginBottom: 20,
  },
  actionButton: {
    backgroundColor: '#3498DB',
    padding: 15,
    borderRadius: 6,
    alignItems: 'center',
    marginBottom: 10,
  },
  logoutButton: {
    backgroundColor: '#E74C3C',
  },
  actionButtonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
});

export default ProfileScreen;