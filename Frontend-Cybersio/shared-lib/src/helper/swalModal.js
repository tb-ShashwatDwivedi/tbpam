import Swal from "sweetalert2";

export const swalModal = async (swalObj) =>{
    const {title, icon = 'warning', background = '#fff', showCancelButton = false, 
        confirmButtonColor = '#3085d6', cancelButtonColor = '#d33', confirmButtonText = 'Yes, delete it!'} = swalObj;

    return Swal.fire({title, icon, background, showCancelButton, 
        confirmButtonColor, cancelButtonColor, confirmButtonText,
    });
}

export const successModal = async (title = 'Success!', text = 'Operation completed successfully.') => {
    return Swal.fire({
        title,
        text,
        icon: 'success',
        confirmButtonColor: '#28a745',
        background: '#fff'
    });
}

export const errorModal = async (title = 'Error!', text = 'Something went wrong.') => {
    return Swal.fire({
        title,
        text,
        icon: 'error',
        confirmButtonColor: '#dc3545',
        background: '#fff'
    });
}

export const confirmModal = async (title = 'Are you sure?', text = 'This action cannot be undone.') => {
    return Swal.fire({
        title,
        text,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Yes, proceed!',
        cancelButtonText: 'Cancel',
        background: '#fff'
    });
}

export const infoModal = async (title = 'Information', text = 'Please note this information.') => {
    return Swal.fire({
        title,
        text,
        icon: 'info',
        confirmButtonColor: '#17a2b8',
        background: '#fff'
    });
}

export const loadingModal = async (title = 'Loading...', text = 'Please wait while we process your request.') => {
    return Swal.fire({
        title,
        text,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
            Swal.showLoading();
        },
        background: '#fff'
    });
}

export const inputModal = async (title = 'Enter Information', inputType = 'text', inputPlaceholder = 'Type here...') => {
    return Swal.fire({
        title,
        input: inputType,
        inputPlaceholder,
        showCancelButton: true,
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Submit',
        cancelButtonText: 'Cancel',
        background: '#fff',
        inputValidator: (value) => {
            if (!value) {
                return 'You need to write something!';
            }
        }
    });
}

export const selectModal = async (title = 'Select Option', options = [], inputPlaceholder = 'Select an option') => {
    return Swal.fire({
        title,
        input: 'select',
        inputOptions: options,
        inputPlaceholder,
        showCancelButton: true,
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Select',
        cancelButtonText: 'Cancel',
        background: '#fff',
        inputValidator: (value) => {
            if (!value) {
                return 'You need to select an option!';
            }
        }
    });
}

export const closeModal = () => {
    Swal.close();
}